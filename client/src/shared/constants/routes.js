export const ROUTES = {
  LOGIN: "/login",
  SIGNUP: "/signup",
  MATCHES: "/matches",
  LEADERBOARD: "/leaderboard",
  PROFILE: "/profile",
  ADMIN: "/admin",
  ADMIN_SIMULATOR: "/admin/simulator",
};

export const matchPath = (matchId) => `/matches/${encodeURIComponent(matchId)}`;

export const ROLES = { FAN: "fan", ADMIN: "admin" };
