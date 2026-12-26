import { Router } from "express";

import MatchPlayer from "../models/MatchPlayer.js";
import Favourite from "../models/Favourite.js";
import { requireAuth } from "../middleware/auth.js";
import { findMatch } from "../middleware/match.js";
import { perUser } from "../middleware/rateLimit.js";

const router = Router({ mergeParams: true });
const limit = perUser(30, 60 * 1000, "Too many idol updates. Try again shortly.");

const MAX_IDOLS = 3;

function publicPlayer(p) {
  return {
    id: p.playerId,
    name: p.name,
    team: p.team,
    role: p.role,
    playingStatus: p.playingStatus,
  };
}

// GET /api/matches/:id/idols -> the logged-in user's favourites for this match
router.get("/", requireAuth, findMatch, async (req, res) => {
  const rows = await Favourite.find({
    userId: req.user._id,
    matchId: req.match._id,
  }).lean();

  const ids = rows.map((r) => r.playerId);
  const players = await MatchPlayer.find({
    matchId: req.match._id,
    playerId: { $in: ids },
  }).lean();

  const byId = new Map(players.map((p) => [p.playerId, p]));
  res.json({
    matchId: req.match._id,
    playerIds: ids,
    players: ids
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map(publicPlayer),
  });
});

// PUT /api/matches/:id/idols -> replace the user's favourites (max 3, valid roster players only)
router.put("/", requireAuth, limit, findMatch, async (req, res) => {
  const raw = req.body?.playerIds;
  if (!Array.isArray(raw)) {
    return res.status(400).json({ error: "playerIds must be an array" });
  }

  // Validate, trim and reject duplicates.
  const ids = [];
  const seen = new Set();
  for (const value of raw) {
    if (typeof value !== "string" || !value.trim()) {
      return res.status(400).json({ error: "playerIds must contain non-empty strings" });
    }
    const id = value.trim();
    if (id.length > 60) {
      return res.status(400).json({ error: "Invalid player id" });
    }
    if (seen.has(id)) {
      return res.status(400).json({ error: "Duplicate players are not allowed" });
    }
    seen.add(id);
    ids.push(id);
  }

  if (ids.length > MAX_IDOLS) {
    return res.status(400).json({ error: `You can follow at most ${MAX_IDOLS} players per match` });
  }

  // Every chosen player must be on this match's roster.
  const roster = ids.length
    ? await MatchPlayer.find({
        matchId: req.match._id,
        playerId: { $in: ids },
      }).lean()
    : [];
  if (roster.length !== ids.length) {
    return res.status(400).json({ error: "One or more players are not on this match's roster" });
  }

  const userId = req.user._id;
  const matchId = req.match._id;

  // Upsert the new selections first, then remove any that were deselected.
  // If the write fails, the previous selections are not lost.
  if (ids.length) {
    await Favourite.bulkWrite(
      ids.map((playerId) => ({
        updateOne: {
          filter: { userId, matchId, playerId },
          update: { $setOnInsert: { userId, matchId, playerId } },
          upsert: true,
        },
      })),
      { ordered: false }
    );
  }
  await Favourite.deleteMany({
    userId,
    matchId,
    playerId: { $nin: ids },
  });

  const byId = new Map(roster.map((p) => [p.playerId, p]));
  res.json({
    matchId,
    playerIds: ids,
    players: ids.map((id) => publicPlayer(byId.get(id))).filter(Boolean),
  });
});

export default router;
