// sessionStorage is a pragmatic interim store for the bearer-token backend.
// It survives a page refresh in the same tab and is cleared when the tab closes.
// It is not XSS-proof. Never store passwords here.
const SESSION_KEY = "krikbuzz.session";

export function saveSession({ token, user }) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token, user }));
  } catch {
    // Storage can be full or blocked. The session still works in memory.
  }
}

export function loadSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;
    return data;
  } catch {
    return null;
  }
}

export function clearSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Nothing to clear.
  }
}
