import { Router } from "express";
import Match from "../models/Match.js";

const router = Router();

// GET /api/matches
router.get("/", async (req, res) => {
  const matches = await Match.find().sort({ createdAt: -1 }).lean();
  res.json({ matches: matches.map(({ _id, ...match }) => ({ id: _id, ...match })) });
});

export default router;
