import { ApiError, apiRequest } from "../../../shared/services/api.js";
import {
  isLeaderboardEntry,
  isLeaderboardPagination,
  PAGE_SIZE,
} from "../utils/leaderboard.js";

const enc = (id) => encodeURIComponent(id);

function safePage(page) {
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}

function safeLimit(limit) {
  return Number.isSafeInteger(limit) && limit >= 1 && limit <= 50 ? limit : PAGE_SIZE;
}

function listPath(matchId, page, limit) {
  const query = `?page=${page}&limit=${limit}`;
  return matchId
    ? `/api/matches/${enc(matchId)}/leaderboard${query}`
    : `/api/leaderboard${query}`;
}

function mePath(matchId) {
  return matchId
    ? `/api/matches/${enc(matchId)}/leaderboard/me`
    : "/api/leaderboard/me";
}

// GET /api/leaderboard or GET /api/matches/:id/leaderboard
// -> { leaderboard: [...], pagination: { page, limit, total, totalPages } }
export async function fetchLeaderboard(
  { matchId = null, page = 1, limit = PAGE_SIZE } = {},
  signal,
) {
  const data = await apiRequest(listPath(matchId, safePage(page), safeLimit(limit)), {
    signal,
  });

  if (
    !Array.isArray(data?.leaderboard) ||
    !data.leaderboard.every(isLeaderboardEntry) ||
    !isLeaderboardPagination(data?.pagination)
  ) {
    throw new ApiError("The server sent an unexpected leaderboard response.", {
      status: 0,
    });
  }

  return { entries: data.leaderboard, pagination: data.pagination };
}

// GET /api/leaderboard/me or GET /api/matches/:id/leaderboard/me
// -> { entry: entry | null }. The backend finds the user from the token.
export async function fetchMyRank({ matchId = null } = {}, signal) {
  const data = await apiRequest(mePath(matchId), { auth: true, signal });
  const entry = data && typeof data === "object" ? data.entry : undefined;

  if (!(entry === null || isLeaderboardEntry(entry))) {
    throw new ApiError("The server sent an unexpected rank response.", {
      status: 0,
    });
  }

  return entry;
}
