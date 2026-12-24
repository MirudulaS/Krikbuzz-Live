import { ApiError, apiRequest } from "../../../shared/services/api.js";
import { mergeBalls } from "../../live-engine/utils/recovery.js";
import { isValidBall } from "../../live-engine/utils/delivery.js";

const enc = (id) => encodeURIComponent(id);

// GET /api/matches -> { matches: [...] }
export async function fetchMatches(signal) {
  const data = await apiRequest("/api/matches", { signal });
  return Array.isArray(data?.matches) ? data.matches : [];
}

// GET /api/matches/:id -> { match, live }
export async function fetchMatchDetail(matchId, signal) {
  const data = await apiRequest(`/api/matches/${enc(matchId)}`, { signal });
  if (!data || typeof data !== "object" || !data.match) {
    throw new ApiError("The server sent an unexpected match response.", { status: 0 });
  }
  return data;
}

// GET /api/matches/:id/simulate -> { running, lastSeq, cycle, innings, complete, target, score }
export async function fetchSimulateStatus(matchId, signal) {
  return apiRequest(`/api/matches/${enc(matchId)}/simulate`, { signal });
}

// GET /api/matches/:id/balls?since=N -> { balls: [...] }
export async function fetchBalls(matchId, since = 0, signal) {
  const safeSince = Number.isSafeInteger(since) && since >= 0 ? since : 0;
  const data = await apiRequest(`/api/matches/${enc(matchId)}/balls?since=${safeSince}`, { signal });
  if (!Array.isArray(data?.balls)) {
    throw new ApiError("The server sent an unexpected ball history response.", { status: 0 });
  }
  return data.balls.filter(isValidBall);
}

// The balls API has no cycle filter. Fetch a window that ends at lastSeq and
// widen it until the window includes a ball from an earlier cycle.
export async function fetchCurrentCycleBalls(matchId, lastSeq, cycle, signal) {
  if (!Number.isSafeInteger(lastSeq) || lastSeq <= 0 || !Number.isInteger(cycle)) return [];
  let windowSize = 600;
  let guard = 0;
  while (guard < 8) {
    guard += 1;
    const since = Math.max(0, lastSeq - windowSize);
    const balls = await fetchBalls(matchId, since, signal);
    if (balls.length === 0) return [];
    const includesEarlierCycle = balls.some((ball) => ball.cycle < cycle);
    if (since === 0 || includesEarlierCycle || windowSize >= lastSeq) {
      return mergeBalls([], balls.filter((ball) => ball.cycle === cycle));
    }
    windowSize *= 2;
  }
  const all = await fetchBalls(matchId, 0, signal);
  return mergeBalls([], all.filter((ball) => ball.cycle === cycle));
}
