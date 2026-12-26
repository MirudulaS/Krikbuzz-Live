import { Router } from "express";

import User from "../models/User.js";
import Match from "../models/Match.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { findMatch } from "../middleware/match.js";
import * as simulator from "../services/simulator.js";
import { perUser } from "../middleware/rateLimit.js";
import { matchContext } from "../services/askTools.js";

const router = Router();

// Every admin endpoint requires authentication and the admin role.
router.use(requireAuth, requireRole("admin"));

// Rate limit sensitive simulator operations per administrator.
const adminOpLimit = perUser(10, 60 * 1000, "Too many admin requests. Try again later.");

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
