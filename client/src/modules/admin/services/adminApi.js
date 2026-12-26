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

export async function fetchAdminMatchPlayers(matchId, { q = "", signal } = {}) {
  const query = q ? `?q=${enc(q)}` : "";
  const data = await apiRequest(`/api/admin/matches/${enc(matchId)}/players${query}`, {
    auth: true,
    signal,
  });
  return {
    ...data,
    players: Array.isArray(data?.players) ? data.players : [],
  };
}

export async function createAdminMatchPlayer(matchId, body) {
  return apiRequest(`/api/admin/matches/${enc(matchId)}/players`, {
    method: "POST",
    body,
    auth: true,
  });
}

export async function updateAdminMatchPlayer(matchId, playerId, body) {
  return apiRequest(`/api/admin/matches/${enc(matchId)}/players/${enc(playerId)}`, {
    method: "PATCH",
    body,
    auth: true,
  });
}

export async function removeAdminMatchPlayer(matchId, playerId) {
  return apiRequest(`/api/admin/matches/${enc(matchId)}/players/${enc(playerId)}`, {
    method: "DELETE",
    auth: true,
  });
}

export { ApiError };
