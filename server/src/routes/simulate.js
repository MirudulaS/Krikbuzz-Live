import { Router } from "express";
import Match from "../models/Match.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import * as simulator from "../services/simulator.js";

// mergeParams gives access to :id from the parent path
const router = Router({ mergeParams: true });

async function findMatch(req, res, next) {
  req.match = await Match.findById(req.params.id).lean();
  if (!req.match) return res.status(404).json({ error: "Match not found" });
  next();
}

// Status is public, so any client can show whether the match is live
router.get("/", findMatch, async (req, res) => {
  res.json(await simulator.status(req.match));
});

// Admin only. Body: { "action": "start" } (default) or { "action": "stop" }
router.post("/", requireAuth, requireRole("admin"), findMatch, async (req, res) => {
  const action = req.body?.action ?? "start";
  if (action !== "start" && action !== "stop") {
    return res.status(400).json({ error: 'action must be "start" or "stop"' });
  }
  await simulator[action](req.match._id);
  res.json({ running: simulator.isRunning(req.match._id) });
});

export default router;
