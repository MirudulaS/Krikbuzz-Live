import { ApiError, apiRequest } from "../../../shared/services/api.js";

const enc = (value) => encodeURIComponent(String(value ?? ""));

export async function fetchAdminDashboard(matchId, signal) {
  const query = matchId ? `?matchId=${enc(matchId)}` : "";
  const data = await apiRequest(`/api/admin/dashboard${query}`, { auth: true, signal });
  return data && typeof data === "object" ? data : {};
}

export async function fetchAdminMatches(signal) {
  const data = await apiRequest("/api/admin/matches", { auth: true, signal });
  return Array.isArray(data?.matches) ? data.matches : [];
}

export async function fetchSimulatorStatus(matchId, signal) {
  const query = matchId ? `?matchId=${enc(matchId)}` : "";
  return apiRequest(`/api/admin/simulator/status${query}`, { auth: true, signal });
}

export async function startSimulator(matchId) {
  return apiRequest("/api/admin/simulator/start", {
    method: "POST",
    body: { matchId },
    auth: true,
  });
}

export async function stopSimulator(matchId) {
  return apiRequest("/api/admin/simulator/stop", {
    method: "POST",
    body: { matchId },
    auth: true,
  });
}

export { ApiError };
