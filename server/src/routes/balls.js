import { Router } from "express";
import Match from "../models/Match.js";
import Ball from "../models/Ball.js";

// mergeParams gives access to :id from the parent path
const router = Router({ mergeParams: true });

router.get("/", async (req, res) => {
  const { since = "0" } = req.query;
  // Digits only: rejects -1, 1.5, abc and repeated values
  if (typeof since !== "string" || !/^\d{1,16}$/.test(since)) {
    return res.status(400).json({ error: "since must be a non-negative integer" });
  }

  if (!Number.isSafeInteger(Number(since))) {
    return res.status(400).json({ error: "since is too large" });
  }

  if (!(await Match.exists({ _id: req.params.id }))) {
    return res.status(404).json({ error: "Match not found" });
  }

  const balls = await Ball.find({ matchId: req.params.id, seq: { $gt: Number(since) } })
    .sort({ seq: 1 })
    .select("-_id")
    .lean();

  res.json({ balls });
});

export default router;