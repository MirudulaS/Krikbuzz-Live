import { Router } from "express";
import Prediction from "../models/Prediction.js";
import User from "../models/User.js";
import { findMatch } from "../middleware/match.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router({ mergeParams: true });

const MATCH_ID_PATTERN = /^[a-z0-9-]{1,40}$/;
const MAX_LIMIT = 50;
const MAX_PAGE = 100000;

export function totals(groups) {
  const users = new Map();
  for (const { _id, count } of groups) {
    const key = String(_id.userId);
    const row = users.get(key) ?? { _id: _id.userId, points: 0, correct: 0, total: 0 };
    row.points += _id.points * count;
    row.total += count;
    if (_id.points === 10) row.correct += count;
    users.set(key, row);
  }
  return [...users.values()];
}

// Highest points first, then most exact picks. Equal on both share a rank.
export function rankRows(rows) {
  const sorted = [...rows].sort(
    (a, b) => b.points - a.points || b.correct - a.correct || String(a._id).localeCompare(String(b._id))
  );
  let rank = 0;
  return sorted.map((row, i) => {
    const prev = sorted[i - 1];
    if (!prev || prev.points !== row.points || prev.correct !== row.correct) rank = i + 1;
    return { ...row, rank };
  });
}

// Validates "page" and "limit". Without them the old top-50 response is kept.
export function parsePagination(query = {}) {
  const hasPagination = query.page !== undefined || query.limit !== undefined;
  const read = (value, fallback, max) => {
    if (value === undefined) return fallback;
    if (typeof value !== "string" || !/^\d{1,6}$/.test(value)) return null;
    const number = Number(value);
    if (!Number.isSafeInteger(number) || number < 1 || number > max) return null;
    return number;
  };

  const page = read(query.page, 1, MAX_PAGE);
  const limit = read(query.limit, MAX_LIMIT, MAX_LIMIT);
  if (page === null || limit === null) return null;
  return { page, limit, paginated: hasPagination };
}

// Counts scored predictions per user and score (10, 3 or 0), then ranks them.
async function rankedRows(matchId) {
  const groups = await Prediction.aggregate([
    { $match: { status: "scored", ...(matchId && { matchId }) } },
    { $group: { _id: { userId: "$userId", points: "$points" }, count: { $sum: 1 } } },
  ]);
  return rankRows(totals(groups));
}

// Names only: no emails or other account details.
async function namesFor(userIds) {
  if (!userIds.length) return new Map();
  const users = await User.find({ _id: { $in: userIds } }).select("name").lean();
  return new Map(users.map((user) => [String(user._id), user.name]));
}

function publicEntry(row, name) {
  return {
    rank: row.rank,
    userId: String(row._id),
    name: name ?? "Former fan",
    points: row.points,
    correct: row.correct,
    total: row.total,
    accuracy: row.total > 0 ? Math.round((row.correct / row.total) * 100) : null,
  };
}

async function sendLeaderboard(res, matchId, pagination) {
  const rows = await rankedRows(matchId);
  const total = rows.length;
  const start = (pagination.page - 1) * pagination.limit;
  const pageRows = rows.slice(start, start + pagination.limit);
  const names = await namesFor(pageRows.map((row) => row._id));
  const leaderboard = pageRows.map((row) => publicEntry(row, names.get(String(row._id))));

  const body = { leaderboard };
  if (pagination.paginated) {
    body.pagination = {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / pagination.limit),
    };
  }
  res.json(body);
}

async function currentEntry(matchId, user) {
  const rows = await rankedRows(matchId);
  const row = rows.find((item) => String(item._id) === String(user._id));
  if (!row) return null;
  return publicEntry(row, user.name);
}

function sendInvalidPagination(res) {
  return res.status(400).json({ error: `Invalid pagination. page must be 1-${MAX_PAGE} and limit 1-${MAX_LIMIT}.` });
}

// GET /api/matches/:id/leaderboard
export const matchLeaderboard = Router({ mergeParams: true });

// GET /api/matches/:id/leaderboard/me
matchLeaderboard.get("/me", requireAuth, findMatch, async (req, res) => {
  res.json({ entry: await currentEntry(req.match._id, req.user) });
});

matchLeaderboard.get("/", findMatch, async (req, res) => {
  const pagination = parsePagination(req.query);
  if (!pagination) return sendInvalidPagination(res);
  await sendLeaderboard(res, req.match._id, pagination);
});

// GET /api/leaderboard/me. The user comes only from the verified token.
router.get("/me", requireAuth, async (req, res) => {
  res.json({ entry: await currentEntry(undefined, req.user) });
});

// GET /api/leaderboard (all matches) or ?matchId=demo
router.get("/", async (req, res) => {
  const { matchId } = req.query;
  if (matchId !== undefined && (typeof matchId !== "string" || !MATCH_ID_PATTERN.test(matchId))) {
    return res.status(400).json({ error: "Invalid matchId" });
  }
  const pagination = parsePagination(req.query);
  if (!pagination) return sendInvalidPagination(res);
  await sendLeaderboard(res, matchId, pagination);
});

export default router;
