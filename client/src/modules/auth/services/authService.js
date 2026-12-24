
import { ApiError, apiRequest } from "../../../shared/services/api.js";
import {
  clearSession,
  loadSession,
  saveSession,
} from "../../../shared/utils/storage.js";
import { isTokenExpired } from "../../../shared/utils/jwt.js";
import { ROLES } from "../../../shared/constants/routes.js";

const VALID_ROLES = new Set([ROLES.FAN, ROLES.ADMIN]);

export function isValidUser(user) {
  return Boolean(
    user &&
      typeof user === "object" &&
      typeof user.id === "string" &&
      user.id &&
      typeof user.email === "string" &&
      user.email &&
      typeof user.name === "string" &&
      typeof user.role === "string" &&
      VALID_ROLES.has(user.role),
  );
}

// Reads a backend auth response.
// The backend is the source of truth for token and role.
function readAuthResponse(data) {
  if (!data || typeof data !== "object") return null;

  const { token, user } = data;

  if (
    typeof token !== "string" ||
    token.split(".").length !== 3 ||
    !isValidUser(user)
  ) {
    return null;
  }

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
}

// Reads the user returned by GET /api/auth/me.
function readCurrentUser(data) {
  if (!data || typeof data !== "object" || !isValidUser(data.user)) {
    throw new ApiError(
      "The server sent an unexpected session response. Please try again.",
      { status: 0 },
    );
  }

  const user = data.user;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

let pendingLogin = null;
let pendingSignup = null;

// POST /api/auth/login -> { token, user }
export function login({ email, password }) {
  if (pendingLogin) return pendingLogin;

  pendingLogin = (async () => {
    const data = await apiRequest("/api/auth/login", {
      method: "POST",
      body: {
        email: String(email ?? "").trim().toLowerCase(),
        password: String(password ?? ""),
      },
    });

    const parsed = readAuthResponse(data);

    if (!parsed) {
      throw new ApiError(
        "The server sent an unexpected response. Try again.",
        { status: 0 },
      );
    }

    return parsed;
  })().finally(() => {
    pendingLogin = null;
  });

  return pendingLogin;
}

// POST /api/auth/signup -> { token, user }
// If the response has no token, the account was created but not logged in.
export function signup({ name, email, password }) {
  if (pendingSignup) return pendingSignup;

  pendingSignup = (async () => {
    const data = await apiRequest("/api/auth/signup", {
      method: "POST",
      body: {
        name: String(name ?? "").trim(),
        email: String(email ?? "").trim().toLowerCase(),
        password: String(password ?? ""),
      },
    });

    return readAuthResponse(data) ?? {
      token: null,
      user: null,
    };
  })().finally(() => {
    pendingSignup = null;
  });

  return pendingSignup;
}

// GET /api/auth/me -> { user }
// Requires the configured API client to attach the saved Bearer token.
export async function getCurrentUser() {
  const data = await apiRequest("/api/auth/me", {
    method: "GET",
    auth: true,
  });

  return readCurrentUser(data);
}

// Restore a saved session from sessionStorage.
// This is only a preliminary local check.
// The backend must still verify the token before access is granted.
export function restoreSession() {
  const saved = loadSession();

  if (!saved) return null;

  const { token, user } = saved;

  if (
    typeof token !== "string" ||
    token.split(".").length !== 3 ||
    !isValidUser(user) ||
    isTokenExpired(token)
  ) {
    clearSession();
    return null;
  }

  return { token, user };
}

export { clearSession, saveSession };
