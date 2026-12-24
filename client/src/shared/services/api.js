// One configured API client. Components must not call fetch() directly.
const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const DEFAULT_TIMEOUT_MS = 10000;

let getToken = () => null;
let onUnauthorized = () => {};

export function configureApi({ getToken: tokenGetter, onUnauthorized: handler } = {}) {
  getToken = typeof tokenGetter === "function" ? tokenGetter : () => null;
  onUnauthorized = typeof handler === "function" ? handler : () => {};
}

export class ApiError extends Error {
  constructor(message, { status = 0, data = null, cause = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
    if (cause) this.cause = cause;
  }
}

export async function apiRequest(path, { method = "GET", body, auth = false, signal, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  if (typeof path !== "string" || !path.startsWith("/")) {
    throw new Error("API path must start with /");
  }

  const controller = new AbortController();
  const timeoutError = new DOMException("Request timed out", "TimeoutError");
  const timer = setTimeout(() => controller.abort(timeoutError), timeoutMs);

  const forwardAbort = () => controller.abort(signal?.reason);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener("abort", forwardAbort, { once: true });
  }

  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  try {
    const response = await fetch(API_BASE + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const text = await response.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }

    if (!response.ok) {
      const message =
        (data && typeof data.error === "string" && data.error) ||
        (response.status === 401
          ? "Login required"
          : response.status === 403
            ? "You do not have access to this action"
            : "The server could not complete the request");
      if (response.status === 401 && auth) onUnauthorized();
      throw new ApiError(message, { status: response.status, data });
    }

    return data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (signal?.aborted) throw err;
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      throw new ApiError("The request timed out. Check your connection and try again.", { cause: err });
    }
    throw new ApiError("Network error. Check your connection and try again.", { cause: err });
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener("abort", forwardAbort);
  }
}
