import { Router } from "express";

import MatchPlayer from "../models/MatchPlayer.js";
import Favourite from "../models/Favourite.js";
import { requireAuth } from "../middleware/auth.js";
import { findMatch } from "../middleware/match.js";
import { perUser } from "../middleware/rateLimit.js";
import { isPlayerAvailable } from "../services/roster.js";
import { loadIdolPerformance } from "../services/performance.js";

const router = Router({ mergeParams: true });
const limit = perUser(30, 60 * 1000, "Too many idol updates. Try again shortly.");
const performanceLimit = perUser(120, 60 * 1000, "Too many performance requests. Try again shortly.");

const MAX_IDOLS = 3;

function publicPlayer(p) {
  return {
    id: p.playerId,
    name: p.name,
    team: p.team,
    role: p.role,
    playingStatus: p.playingStatus,
    imageUrl: p.imageUrl ?? "",
    active: p.active !== false,
    availableForIdols: isPlayerAvailable(p),
  };
}

function parseIdList(raw) {
  if (typeof raw !== "string") return { error: "playerIds must be a comma-separated list" };
  const ids = [];
  const seen = new Set();
  for (const value of raw.split(",")) {
    const id = value.trim();
    if (!id) continue;
    if (id.length > 60) return { error: "Invalid player id" };
    if (seen.has(id)) return { error: "Duplicate players are not allowed" };
    seen.add(id);
    ids.push(id);
  }
  if (ids.length > MAX_IDOLS) {
    return { error: `You can follow at most ${MAX_IDOLS} players per match` };
  }
  return { ids };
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
  const activeIds = [];
  const availablePlayers = [];
  const unavailablePlayers = [];
  for (const id of ids) {
    const player = byId.get(id);
    if (player && isPlayerAvailable(player)) {
      activeIds.push(id);
      availablePlayers.push(publicPlayer(player));
    } else if (player) {
      unavailablePlayers.push(publicPlayer(player));
    } else {
      unavailablePlayers.push({
        id,
        name: "Unavailable player",
        team: "",
        role: "",
        playingStatus: "inactive",
        imageUrl: "",
        active: false,
        availableForIdols: false,
      });
    }
  }

  res.json({
    matchId: req.match._id,
    playerIds: activeIds,
    players: availablePlayers,
    unavailablePlayers,
  });
});

// GET /api/matches/:id/idols/performance
// Returns saved idols by default, or the up-to-three active players in ?playerIds=.
router.get("/performance", requireAuth, performanceLimit, findMatch, async (req, res) => {
  let requestedIds = null;
  if (req.query.playerIds !== undefined) {
    const parsed = parseIdList(req.query.playerIds);
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    requestedIds = parsed.ids;
  }

  let ids = requestedIds;
  if (ids === null) {
    const favourites = await Favourite.find({
      userId: req.user._id,
      matchId: req.match._id,
    }).lean();
    ids = [...new Set(favourites.map((row) => row.playerId))];
  }

  const players = ids.length
    ? await MatchPlayer.find({
        matchId: req.match._id,
        playerId: { $in: ids },
        active: { $ne: false },
        playingStatus: { $ne: "not_playing" },
      }).lean()
    : [];
  const byId = new Map(players.map((p) => [p.playerId, p]));
  const ordered = ids.map((id) => byId.get(id)).filter(Boolean);

  if (requestedIds !== null && ordered.length !== ids.length) {
    return res
      .status(400)
      .json({ error: "One or more players are not available in this match's roster" });
  }

  const data = await loadIdolPerformance(req.match, ordered);
  res.json(data);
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

  // Every chosen player must be on this match's roster and available for selection.
  const roster = ids.length
    ? await MatchPlayer.find({
        matchId: req.match._id,
        playerId: { $in: ids },
        active: { $ne: false },
        playingStatus: { $ne: "not_playing" },
      }).lean()
    : [];
  const availableRoster = roster.filter(isPlayerAvailable);
  if (availableRoster.length !== ids.length) {
    return res.status(400).json({ error: "One or more players are not available in this match's roster" });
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

  const byId = new Map(availableRoster.map((p) => [p.playerId, p]));
  res.json({
    matchId,
    playerIds: ids,
    players: ids.map((id) => publicPlayer(byId.get(id))).filter(Boolean),
    unavailablePlayers: [],
  });
});

export default router;
