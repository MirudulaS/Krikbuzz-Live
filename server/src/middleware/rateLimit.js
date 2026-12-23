import { rateLimit } from "express-rate-limit";

// Counted per logged-in user, so use it after requireAuth.
// The store is in memory: with more than one server instance, use a shared store.
export const perUser = (limit, windowMs, error) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => String(req.user._id),
    message: { error },
  });
