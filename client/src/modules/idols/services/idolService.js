import { ApiError, apiRequest } from "../../../shared/services/api.js";

const enc = (id) => encodeURIComponent(String(id ?? ""));

function isPlayer(value) {
  return (
    value &&
    typeof value === "object" &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.team === "string"
  );
}

export async function fetchMatchPlayers(matchId, signal) {
  const data = await apiRequest(`/api/matches/${enc(matchId)}/players`, { signal });
  if (!Array.isArray(data?.players)) {
    throw new ApiError("The server sent an unexpected roster response.", { status: 0 });
  }
  return data.players.filter(isPlayer);
}

export async function fetchIdols(matchId, signal) {
  const data = await apiRequest(`/api/matches/${enc(matchId)}/idols`, { auth: true, signal });
  const ids = Array.isArray(data?.playerIds) ? data.playerIds.filter((v) => typeof v === "string") : [];
  const players = Array.isArray(data?.players) ? data.players.filter(isPlayer) : [];
  return { playerIds: ids, players };
}

export async function updateIdols(matchId, playerIds, signal) {
  const data = await apiRequest(`/api/matches/${enc(matchId)}/idols`, {
    method: "PUT",
    auth: true,
    body: { playerIds },
    signal,
  });
  const ids = Array.isArray(data?.playerIds) ? data.playerIds.filter((v) => typeof v === "string") : [];
  const players = Array.isArray(data?.players) ? data.players.filter(isPlayer) : [];
  return { playerIds: ids, players };
}