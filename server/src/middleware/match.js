import Match from "../models/Match.js";

// Loads req.match from :id, or answers 404
export async function findMatch(req, res, next) {
  req.match = await Match.findById(req.params.id).lean();
  if (!req.match) return res.status(404).json({ error: "Match not found" });
  next();
}
