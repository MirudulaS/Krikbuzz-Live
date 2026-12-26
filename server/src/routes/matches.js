import { Router } from "express";
import Match from "../models/Match.js";
import MatchPlayer from "../models/MatchPlayer.js";
import { findMatch } from "../middleware/match.js";
import { matchContext } from "../services/askTools.js";

const router = Router();

// GET /api/matches
router.get("/", async (req, res) => {
  const matches = await Match.find().sort({ createdAt: -1 }).lean();
  res.json({ matches: matches.map(({ _id, ...match }) => ({ id: _id, ...match })) });
});

// GET /api/matches/:id/players -> roster for this match
router.get("/:id/players", findMatch, async (req, res) => {
  const players = await MatchPlayer.find({ matchId: req.match._id })
    .sort({ team: 1, name: 1 })
    .lean();
  res.json({
    matchId: req.match._id,
    players: players.map(({ _id, matchId, ...p }) => ({
      id: p.playerId,
      name: p.name,
      team: p.team,
      role: p.role,
      playingStatus: p.playingStatus,
    })),
  });
});

// GET /api/matches/:id: the scoreboard
router.get("/:id", findMatch, async (req, res) => {
  const { _id, ...match } = req.match;
  const { state, score, target, batting, bowling, balls } = await matchContext(req.match);
  res.json({
    match: { id: _id, ...match },
    live: balls.length
      ? {
          cycle: state.cycle,
          innings: state.innings,
          complete: state.complete,
          batting,
          bowling,
          striker: state.striker,
          nonStriker: state.nonStriker,
          score,
          target,
          lastSeq: balls.at(-1).seq,
        }
      : null,
  });
});

export default router;