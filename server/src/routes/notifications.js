import { Router } from "express";
import mongoose from "mongoose";

import Notification from "../models/Notification.js";
import User from "../models/User.js";
import { requireAuth } from "../middleware/auth.js";
import { perUser } from "../middleware/rateLimit.js";

const router = Router();
const limit = perUser(60, 60 * 1000, "Too many notification requests. Try again shortly.");

const EVENT_TITLES = {
  enters_batting: "In to bat",
  starts_bowling: "Into the attack",
  four: "FOUR!",
  six: "SIX!",
  fifty: "HALF-CENTURY!",
  hundred: "CENTURY!",
  dismissed: "Dismissed",
  bowler_wicket: "WICKET!",
};

function publicNotification(n) {
  return {
    id: String(n._id),
    notificationId: n.notificationId,
    matchId: n.matchId,
    playerId: n.playerId,
    playerName: n.playerName ?? "",
    playerRole: n.playerRole ?? "",
    playerTeam: n.playerTeam ?? "",
    eventType: n.eventType,
    title: n.title || EVENT_TITLES[n.eventType] || "",
    seq: n.seq,
    timestamp: n.timestamp,
    message: n.message,
    read: n.read,
    createdAt: n.createdAt,
  };
}

// GET /api/notifications
router.get("/", requireAuth, limit, async (req, res) => {
  const { matchId, unread } = req.query;
  const filter = { userId: req.user._id };
  const scope = { userId: req.user._id };
  if (typeof matchId === "string" && matchId.trim()) {
    const id = matchId.trim();
    if (id.length > 40) return res.status(400).json({ error: "Invalid match id" });
    filter.matchId = id;
    scope.matchId = id;
  }
  if (unread === "true" || unread === "1") filter.read = false;

  const rawLimit = Number(req.query.limit);
  const limitN = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 50;

  const { before } = req.query;
  if (before !== undefined) {
    const date = typeof before === "string" ? new Date(before) : new Date(NaN);
    if (Number.isNaN(date.getTime())) return res.status(400).json({ error: "before must be a date" });
    filter.createdAt = { $lt: date };
  }

  const rows = await Notification.find(filter).sort({ createdAt: -1 }).limit(limitN).lean();
  // Unread count uses the same match scope, so a match history shows its own count.
  const unreadCount = await Notification.countDocuments({ ...scope, read: false });

  res.json({
    notifications: rows.map(publicNotification),
    unreadCount,
  });
});

// PATCH /api/notifications/preferences
router.patch("/preferences", requireAuth, limit, async (req, res) => {
  const body = req.body || {};
  const update = {};
  if (typeof body.inApp === "boolean") update["notificationPrefs.inApp"] = body.inApp;
  if (typeof body.browser === "boolean") update["notificationPrefs.browser"] = body.browser;
  if (typeof body.celebrations === "boolean") update["notificationPrefs.celebrations"] = body.celebrations;

  if (Object.keys(update).length === 0) {
    return res.status(400).json({ error: "No valid preferences provided" });
  }

  await User.updateOne({ _id: req.user._id }, { $set: update });
  const user = await User.findById(req.user._id).lean();
  res.json({ preferences: user?.notificationPrefs ?? {} });
});

// GET /api/notifications/preferences
router.get("/preferences", requireAuth, async (req, res) => {
  const user = await User.findById(req.user._id).lean();
  res.json({ preferences: user?.notificationPrefs ?? { inApp: true, browser: false, celebrations: true } });
});

// PATCH /api/notifications/:notificationId/read
// Accepts either the database id or the stable event notificationId.
router.patch("/:notificationId/read", requireAuth, limit, async (req, res) => {
  const raw = req.params.notificationId;
  if (typeof raw !== "string" || !raw.trim() || raw.length > 200) {
    return res.status(400).json({ error: "Invalid notification id" });
  }
  const notificationId = raw.trim();

  const scopes = [{ notificationId }];
  if (mongoose.isValidObjectId(notificationId)) {
    scopes.push({ _id: notificationId });
  }

  const result = await Notification.updateOne(
    { userId: req.user._id, $or: scopes },
    { $set: { read: true } }
  );
  if (!result.matchedCount) return res.status(404).json({ error: "Notification not found" });
  res.json({ read: true });
});

export default router;
