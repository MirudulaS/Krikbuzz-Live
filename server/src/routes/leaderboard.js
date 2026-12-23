import { Router } from "express";
import Prediction from "../models/Prediction.js";
import User from "../models/User.js";
import { findMatch } from "../middleware/match.js";

const router = Router({ mergeParams: true });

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

// Top 50, for one match or (with no matchId) for all of them
async function leaderboard(matchId) {
  // Count predictions per user and score (10, 3 or 0), then add them up
  const groups = await Prediction.aggregate([
    { $match: { status: "scored", ...(matchId && { matchId }) } },
    { $group: { _id: { userId: "$userId", points: "$points" }, count: { $sum: 1 } } },
  ]);
  const rows = totals(groups);
  const top = rankRows(rows).slice(0, 50);
  const users = await User.find({ _id: { $in: top.map((r) => r._id) } }).select("name").lean();
  const names = new Map(users.map((u) => [String(u._id), u.name]));

  // Names only: no emails or other account details
  return top.map((r) => ({
    rank: r.rank,
    userId: String(r._id),
    name: names.get(String(r._id)) ?? "Former fan",
    points: r.points,
    correct: r.correct,
    total: r.total,
    accuracy: Math.round((r.correct / r.total) * 100),
  }));
}

// GET /api/matches/:id/leaderboard
export const matchLeaderboard = Router({ mergeParams: true });
matchLeaderboard.get("/", findMatch, async (req, res) => {
  res.json({ leaderboard: await leaderboard(req.match._id) });
});

// GET /api/leaderboard (all matches) or ?matchId=demo
router.get("/", async (req, res) => {
  const { matchId } = req.query;
  if (matchId !== undefined && (typeof matchId !== "string" || !/^[a-z0-9-]{1,40}$/.test(matchId))) {
    return res.status(400).json({ error: "Invalid matchId" });
  }
  res.json({ leaderboard: await leaderboard(matchId) });
});

export default router;
