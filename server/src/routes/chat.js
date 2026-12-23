import { Router } from "express";
import mongoose from "mongoose";
import ChatMessage from "../models/ChatMessage.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { findMatch } from "../middleware/match.js";
import { perUser } from "../middleware/rateLimit.js";
import { moderate } from "../services/moderation.js";
import { publish } from "../services/hub.js";

const router = Router({ mergeParams: true });
const limit = perUser(5, 10 * 1000, "Slow down: 5 messages per 10 seconds.");

const publicMessage = (m) => ({
  id: String(m._id),
  matchId: m.matchId,
  userId: String(m.userId),
  name: m.name,
  text: m.text,
  createdAt: m.createdAt,
});

// Newest 50, oldest first. ?before=<ISO date> loads the page before.
router.get("/", findMatch, async (req, res) => {
  const filter = { matchId: req.match._id, deleted: false };
  const { before } = req.query;
  if (before !== undefined) {
    const date = typeof before === "string" ? new Date(before) : new Date(NaN);
    if (Number.isNaN(date.getTime())) return res.status(400).json({ error: "before must be a date" });
    filter.createdAt = { $lt: date };
  }
  const rows = await ChatMessage.find(filter).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ messages: rows.reverse().map(publicMessage) });
});

router.post("/", requireAuth, limit, findMatch, async (req, res) => {
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text || text.length > 300) {
    return res.status(400).json({ error: "text must be 1 to 300 characters" });
  }
  const reason = await moderate(text);
  if (reason) return res.status(422).json({ error: `Message rejected: ${reason}` });

  const saved = await ChatMessage.create({
    matchId: req.match._id,
    userId: req.user._id,
    name: req.user.name,
    text,
  });
  const message = publicMessage(saved);
  publish(req.match._id, { type: "chat", matchId: req.match._id, message });
  res.status(201).json({ message });
});

// Admins can remove a message
router.delete("/:messageId", requireAuth, requireRole("admin"), findMatch, async (req, res) => {
  const { messageId } = req.params;
  const found =
    mongoose.isValidObjectId(messageId) &&
    (await ChatMessage.updateOne({ _id: messageId, matchId: req.match._id }, { $set: { deleted: true } }))
      .matchedCount;
  if (!found) return res.status(404).json({ error: "Message not found" });
  publish(req.match._id, { type: "chat_deleted", matchId: req.match._id, id: messageId });
  res.json({ deleted: true });
});

export default router;