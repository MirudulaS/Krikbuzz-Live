import { Router } from "express";

import User from "../models/User.js";
import Match from "../models/Match.js";
import MatchPlayer, { PLAYER_ROLES, PLAYING_STATUSES } from "../models/MatchPlayer.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { findMatch } from "../middleware/match.js";
import * as simulator from "../services/simulator.js";
import { perUser } from "../middleware/rateLimit.js";
import { matchContext } from "../services/askTools.js";
import { isPlayerAvailable, slugifyPlayerName } from "../services/roster.js";
import { publish } from "../services/hub.js";

const router = Router();

// Every admin endpoint requires authentication and the admin role.
router.use(requireAuth, requireRole("admin"));

// Rate limit sensitive simulator operations per administrator.
const adminOpLimit = perUser(10, 60 * 1000, "Too many admin requests. Try again later.");
const rosterWriteLimit = perUser(60, 60 * 1000, "Too many roster updates. Try again later.");

const ROLE_LOOKUP = new Map(
  PLAYER_ROLES.map((role) => [role.toLowerCase().replace(/[^a-z]/g, ""), role]),
);
const STATUS_LOOKUP = new Map(
  PLAYING_STATUSES.map((status) => [status.toLowerCase().replace(/[^a-z]/g, ""), status]),
);

function adminPublicPlayer(p) {
  return {
    id: p.playerId,
    playerId: p.playerId,
    name: p.name,
    team: p.team,
    role: p.role,
    playingStatus: p.playingStatus,
    imageUrl: p.imageUrl ?? "",
    active: p.active !== false,
    availableForIdols: isPlayerAvailable(p),
    createdAt: p.createdAt ?? null,
    updatedAt: p.updatedAt ?? null,
  };
}

function validatePlayerPayload(body, { match, existing = null }) {
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const partial = Boolean(existing);
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const updates = {};

  if (!partial || has("name")) {
    if (typeof input.name !== "string") {
      return { error: "Player name is required" };
    }
    const name = input.name.trim().replace(/\s+/g, " ");
    if (!name || name.length > 60) {
      return { error: "Player name must be 1 to 60 characters" };
    }
    updates.name = name;
  }

  if (!partial || has("team")) {
    if (typeof input.team !== "string" || !input.team.trim()) {
      return { error: "Team is required" };
    }
    const requested = input.team.trim();
    const team = (Array.isArray(match.teams) ? match.teams : []).find(
      (value) => String(value).toLowerCase() === requested.toLowerCase(),
    );
    if (!team) {
      return { error: "Team must be one of the teams in this match" };
    }
    updates.team = team;
  }

  if (!partial || has("role")) {
    if (has("role")) {
      if (typeof input.role !== "string") {
        return { error: "Playing role is invalid" };
      }
      const role = ROLE_LOOKUP.get(input.role.toLowerCase().replace(/[^a-z]/g, ""));
      if (!role) {
        return { error: "Playing role must be Batter, Bowler, All-rounder or Wicketkeeper" };
      }
      updates.role = role;
    } else {
      updates.role = "Batter";
    }
  }

  if (!partial || has("playingStatus")) {
    if (has("playingStatus")) {
      if (typeof input.playingStatus !== "string") {
        return { error: "Playing status is invalid" };
      }
      const status = STATUS_LOOKUP.get(
        input.playingStatus.toLowerCase().replace(/[^a-z]/g, ""),
      );
      if (!status) {
        return { error: "Playing status must be playing, substitute or not_playing" };
      }
      updates.playingStatus = status;
    } else {
      updates.playingStatus = "playing";
    }
  }

  if (has("active")) {
    if (typeof input.active !== "boolean") {
      return { error: "active must be true or false" };
    }
    updates.active = input.active;
  } else if (!partial) {
    updates.active = true;
  }

  if (has("imageUrl")) {
    if (typeof input.imageUrl !== "string") {
      return { error: "Image URL must be text" };
    }
    const imageUrl = input.imageUrl.trim();
    if (imageUrl.length > 500) {
      return { error: "Image URL must be 500 characters or fewer" };
    }
    if (imageUrl && !/^https?:\/\/[^\s]+$/i.test(imageUrl)) {
      return { error: "Image URL must start with http:// or https://" };
    }
    updates.imageUrl = imageUrl;
  } else if (!partial) {
    updates.imageUrl = "";
  }

  if (!partial && has("playerId") && input.playerId !== "" && input.playerId !== undefined) {
    if (typeof input.playerId !== "string" || !/^[a-z0-9-]{1,60}$/.test(input.playerId.trim())) {
      return { error: "Player ID must use lowercase letters, digits and hyphens" };
    }
    updates.playerId = input.playerId.trim();
  }

  if (has("playerId") && input.playerId !== undefined && input.playerId !== "" && partial) {
    if (typeof input.playerId !== "string" || input.playerId.trim() !== existing.playerId) {
      return { error: "Player ID cannot be changed" };
    }
  }

  if (partial && Object.keys(updates).length === 0) {
    return { error: "No valid player fields to update" };
  }

  return { updates };
}

function publishRosterUpdate(matchId, action, playerId) {
  publish(matchId, {
    type: "roster_updated",
    matchId,
    action,
    playerId,
  });
}

function matchIdFrom(req) {
  return (
    req.params?.matchId ||
    req.body?.matchId ||
    req.body?.match ||
    req.body?.id ||
    req.query?.matchId ||
    null
  );
}

async function loadMatch(req, res) {
  const matchId = matchIdFrom(req);
  if (!matchId) {
    res.status(400).json({ error: "matchId is required" });
    return null;
  }
  const match = await Match.findById(matchId).lean();
  if (!match) {
    res.status(404).json({ error: "Match not found" });
    return null;
  }
  return match;
}

// GET /api/admin/dashboard
router.get("/dashboard", async (req, res) => {
  const totalUsers = await User.countDocuments();
  const matches = await Match.find().sort({ createdAt: -1 }).lean();

  const requested = matchIdFrom(req);
  const matchId = requested || matches[0]?._id || "demo";
  let match = null;
  try {
    match = await Match.findById(matchId).lean();
  } catch {
    match = null;
  }

  let simulatorStatus = null;
  let live = null;
  if (match) {
    simulatorStatus = await simulator.status(match);
    try {
      const ctx = await matchContext(match);
      live = {
        cycle: ctx.state.cycle,
        innings: ctx.state.innings,
        complete: ctx.state.complete,
        batting: ctx.batting,
        bowling: ctx.bowling,
        striker: ctx.state.striker,
        nonStriker: ctx.state.nonStriker,
        score: ctx.score,
        target: ctx.target,
        lastSeq: ctx.balls.length ? ctx.balls.at(-1).seq : 0,
      };
    } catch {
      live = null;
    }
  }

  res.json({
    generatedAt: new Date().toISOString(),
    lastUpdated: new Date().toISOString(),
    users: { total: totalUsers },
    totalUsers,
    matches: { total: matches.length },
    totalMatches: matches.length,
    match: match
      ? {
          id: match._id,
          title: match.title,
          teams: match.teams,
          oversPerInnings: match.oversPerInnings,
          status: match.status,
          simulating: match.simulating,
        }
      : null,
    activeMatch: match
      ? {
          id: match._id,
          title: match.title,
          teams: match.teams,
          oversPerInnings: match.oversPerInnings,
          status: match.status,
          simulating: match.simulating,
        }
      : null,
    simulator: simulatorStatus,
    simulatorStatus,
    live,
    matchesList: matches.map(({ _id, ...m }) => ({ id: _id, ...m })),
    errors: [],
  });
});

// GET /api/admin/matches
router.get("/matches", async (_req, res) => {
  const matches = await Match.find().sort({ createdAt: -1 }).lean();
  const list = matches.map(({ _id, ...m }) => ({
    id: _id,
    ...m,
    simulatorRunning: simulator.isRunning(_id),
  }));
  res.json({ matches: list });
});

// GET /api/admin/matches/:matchId/players
router.get("/matches/:matchId/players", async (req, res) => {
  const match = await loadMatch(req, res);
  if (!match) return;
  const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
  const players = await MatchPlayer.find({ matchId: match._id }).lean();
  const filtered = [...players]
    .filter((player) => {
      if (!q) return true;
      return [player.name, player.playerId, player.team, player.role]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q));
    })
    .sort((a, b) =>
      String(a.team).localeCompare(String(b.team)) || String(a.name).localeCompare(String(b.name)),
    )
    .map(adminPublicPlayer);
  res.json({
    matchId: match._id,
    match: { id: match._id, title: match.title, teams: match.teams },
    total: players.length,
    players: filtered,
  });
});

async function loadRoster(match) {
  return MatchPlayer.find({ matchId: match._id }).lean();
}

// POST /api/admin/matches/:matchId/players
router.post("/matches/:matchId/players", rosterWriteLimit, async (req, res) => {
  const match = await loadMatch(req, res);
  if (!match) return;
  const parsed = validatePlayerPayload(req.body, { match });
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  const roster = await loadRoster(match);
  const nameKey = parsed.updates.name.toLowerCase();
  if (roster.some((player) => String(player.name).trim().toLowerCase() === nameKey)) {
    return res.status(409).json({ error: "This player is already in the match roster" });
  }

  let playerId = parsed.updates.playerId;
  if (!playerId) {
    const teamIndex = Math.max(0, match.teams.findIndex((team) => team === parsed.updates.team));
    const base = `${slugifyPlayerName(parsed.updates.name) || "player"}-t${teamIndex}`;
    playerId = base;
    let suffix = 2;
    while (roster.some((player) => player.playerId === playerId)) {
      playerId = `${base}-${suffix}`;
      suffix += 1;
    }
  } else if (roster.some((player) => player.playerId === playerId)) {
    return res.status(409).json({ error: "A player with this ID already exists in this match" });
  }

  try {
    const created = await MatchPlayer.create({
      ...parsed.updates,
      matchId: match._id,
      playerId,
    });
    const player =
      typeof created?.toObject === "function" ? created.toObject() : { ...parsed.updates, ...created };
    publishRosterUpdate(match._id, "added", playerId);
    return res.status(201).json({
      message: "Player added to the match roster.",
      player: adminPublicPlayer({ ...player, playerId, matchId: match._id }),
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: "This player is already in the match roster" });
    }
    throw err;
  }
});

// PATCH /api/admin/matches/:matchId/players/:playerId
router.patch("/matches/:matchId/players/:playerId", rosterWriteLimit, async (req, res) => {
  const match = await loadMatch(req, res);
  if (!match) return;
  const playerId = req.params.playerId;
  const roster = await loadRoster(match);
  const existing = roster.find((player) => player.playerId === playerId);
  if (!existing) return res.status(404).json({ error: "Player not found in this match roster" });

  const parsed = validatePlayerPayload(req.body, { match, existing });
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  if (
    parsed.updates.name &&
    roster.some(
      (player) =>
        player.playerId !== playerId &&
        String(player.name).trim().toLowerCase() === parsed.updates.name.toLowerCase(),
    )
  ) {
    return res.status(409).json({ error: "This player is already in the match roster" });
  }

  const result = await MatchPlayer.updateOne(
    { matchId: match._id, playerId },
    { $set: parsed.updates },
  );
  if (!result.matchedCount) {
    return res.status(404).json({ error: "Player not found in this match roster" });
  }
  const updated = { ...existing, ...parsed.updates, playerId };
  publishRosterUpdate(match._id, "updated", playerId);
  return res.json({
    message: "Player details updated.",
    player: adminPublicPlayer(updated),
  });
});

// DELETE /api/admin/matches/:matchId/players/:playerId
// Soft-removes a player: historical balls, statistics and notifications stay intact.
router.delete("/matches/:matchId/players/:playerId", rosterWriteLimit, async (req, res) => {
  const match = await loadMatch(req, res);
  if (!match) return;
  const playerId = req.params.playerId;
  const roster = await loadRoster(match);
  const existing = roster.find((player) => player.playerId === playerId);
  if (!existing) return res.status(404).json({ error: "Player not found in this match roster" });

  if (existing.active !== false) {
    const result = await MatchPlayer.updateOne(
      { matchId: match._id, playerId },
      { $set: { active: false } },
    );
    if (!result.matchedCount) {
      return res.status(404).json({ error: "Player not found in this match roster" });
    }
    publishRosterUpdate(match._id, "removed", playerId);
  }

  const updated = { ...existing, active: false };
  return res.json({
    removed: true,
    message:
      "Player removed from the match roster. Historical records and notifications are preserved.",
    player: adminPublicPlayer(updated),
  });
});

// GET /api/admin/simulator/status (and /:matchId)
router.get("/simulator/status", async (req, res) => {
  const match = await loadMatch(req, res);
  if (!match) return;
  const status = await simulator.status(match);
  res.json({
    matchId: match._id,
    ...status,
    match: { id: match._id, title: match.title, teams: match.teams, status: match.status },
  });
});

router.get("/simulator/status/:matchId", async (req, res) => {
  const match = await loadMatch(req, res);
  if (!match) return;
  const status = await simulator.status(match);
  res.json({
    matchId: match._id,
    ...status,
    match: { id: match._id, title: match.title, teams: match.teams, status: match.status },
  });
});

// POST /api/admin/simulator/start (and /:matchId)
async function handleStart(req, res) {
  const match = await loadMatch(req, res);
  if (!match) return;
  const matchId = match._id;
  const wasRunning = simulator.isRunning(matchId);
  await simulator.start(matchId);
  const running = simulator.isRunning(matchId);
  console.log(`[admin] ${req.user.email} start simulator ${matchId} result=${wasRunning ? "already" : "started"}`);
  res.json({
    status: wasRunning ? "already_running" : "started",
    running,
    matchId,
    message: wasRunning
      ? "Simulator is already running."
      : "Simulator started successfully.",
  });
}

router.post("/simulator/start", adminOpLimit, handleStart);
router.post("/simulator/start/:matchId", adminOpLimit, handleStart);

// POST /api/admin/simulator/stop (and /:matchId)
async function handleStop(req, res) {
  const match = await loadMatch(req, res);
  if (!match) return;
  const matchId = match._id;
  const wasRunning = simulator.isRunning(matchId);
  await simulator.stop(matchId);
  const running = simulator.isRunning(matchId);
  console.log(`[admin] ${req.user.email} stop simulator ${matchId} result=${wasRunning}`);
  res.json({
    status: wasRunning ? "stopped" : "already_stopped",
    running,
    matchId,
    message: wasRunning
      ? "Simulator stopped successfully."
      : "Simulator is already stopped.",
  });
}

router.post("/simulator/stop", adminOpLimit, handleStop);
router.post("/simulator/stop/:matchId", adminOpLimit, handleStop);

export default router;
