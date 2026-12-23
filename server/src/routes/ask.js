import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { findMatch } from "../middleware/match.js";
import { perUser } from "../middleware/rateLimit.js";
import { TOOLS, UNSUPPORTED, pickTool, matchContext } from "../services/askTools.js";

const router = Router({ mergeParams: true });
const limit = perUser(10, 60 * 1000, "Too many questions. Try again in a minute.");

router.post("/", requireAuth, limit, findMatch, async (req, res) => {
  const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
  if (!question || question.length > 200) {
    return res.status(400).json({ error: "question must be 1 to 200 characters" });
  }
  const tool = await pickTool(question);
  if (!tool) return res.json({ question, answer: UNSUPPORTED, tool: null, supported: false });

  const context = await matchContext(req.match);
  const answer = context.balls.length ? TOOLS[tool](context) : "No balls have been bowled yet.";
  res.json({ question, answer, tool, supported: true });
});

export default router;