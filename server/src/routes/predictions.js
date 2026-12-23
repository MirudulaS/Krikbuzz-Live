import { Router } from "express";
import Prediction, { BUCKETS } from "../models/Prediction.js";
import { requireAuth } from "../middleware/auth.js";
import { findMatch } from "../middleware/match.js";
import { perUser } from "../middleware/rateLimit.js";
import { currentWindow } from "../services/predictions.js";

const router = Router({ mergeParams: true });
const limit = perUser(20, 60 * 1000, "Too many predictions. Try again shortly.");

const publicPrediction = ({ _id, userId, ...p }) => ({ id: String(_id), ...p });

// Which over is open, and how many fans picked each bucket (no names)
router.get("/", findMatch, async (req, res) => {
  const window = await currentWindow(req.match);
  const picks = await Prediction.find({ matchId: req.match._id, ...window }).select("bucket").lean();
  const counts = Object.fromEntries(BUCKETS.map((b) => [b, picks.filter((p) => p.bucket === b).length]));
  res.json({ open: window, buckets: BUCKETS, counts });
});

// The logged-in user's own history
router.get("/me", requireAuth, findMatch, async (req, res) => {
  const rows = await Prediction.find({ userId: req.user._id, matchId: req.match._id })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.json({ predictions: rows.map(publicPrediction) });
});

// Body: { "bucket": "4-6", "over": 3 }. "over" is optional and guards against a stale screen.
router.post("/", requireAuth, limit, findMatch, async (req, res) => {
  const { bucket, over } = req.body || {};
  if (!BUCKETS.includes(bucket)) {
    return res.status(400).json({ error: `bucket must be one of ${BUCKETS.join(", ")}` });
  }
  const window = await currentWindow(req.match);
  if (over !== undefined && over !== window.over) {
    return res.status(409).json({ error: "Predictions for that over are closed", open: window });
  }
  try {
    // Only these fields are taken; the user comes from the token, never from the body
    const saved = await Prediction.create({
      userId: req.user._id,
      matchId: req.match._id,
      bucket,
      ...window,
    });
    res.status(201).json({ prediction: publicPrediction(saved.toObject()) });
  } catch (err) {
    if (err.code !== 11000) throw err;
    res.status(409).json({ error: "You have already predicted this over" });
  }
});

export default router;
