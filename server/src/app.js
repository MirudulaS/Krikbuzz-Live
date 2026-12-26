
import express from "express";
import helmet from "helmet";

import { parseOrigins, parseTrustProxy, buildCors } from "./config.js";

import authRoutes from "./routes/auth.js";
import matchRoutes from "./routes/matches.js";
import ballRoutes from "./routes/balls.js";
import simulateRoutes from "./routes/simulate.js";
import predictionRoutes from "./routes/predictions.js";
import leaderboardRoutes, { matchLeaderboard } from "./routes/leaderboard.js";
import chatRoutes from "./routes/chat.js";
import idolRoutes from "./routes/idols.js";
import askRoutes from "./routes/ask.js";
import adminRoutes from "./routes/admin.js";
import notificationRoutes from "./routes/notifications.js";

const app = express();

// Trusted proxy hops: 0 locally, 1 in production unless TRUST_PROXY says otherwise.
app.set(
  "trust proxy",
  parseTrustProxy(process.env.TRUST_PROXY, process.env.NODE_ENV === "production")
);

// Security headers.
app.use(helmet());

// Only the listed frontend origins may call the API from a browser.
app.use(buildCors(parseOrigins(process.env.CLIENT_URL)));

// Request body size restriction.
app.use(express.json({ limit: "10kb" }));

// Health check.
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "ok",
  });
});

// Authentication routes.
app.use("/api/auth", authRoutes);

// Match listing routes.
app.use("/api/matches", matchRoutes);

// Ball-by-ball routes.
// Example: GET /api/matches/demo/balls?since=5
app.use("/api/matches/:id/balls", ballRoutes);

// Match simulator: status, and admin start and stop.
app.use("/api/matches/:id/simulate", simulateRoutes);

// Fan features.
app.use("/api/matches/:id/predictions", predictionRoutes);
app.use("/api/matches/:id/chat", chatRoutes);
app.use("/api/matches/:id/idols", idolRoutes);
app.use("/api/matches/:id/ask", askRoutes);
app.use("/api/matches/:id/leaderboard", matchLeaderboard);
app.use("/api/leaderboard", leaderboardRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/notifications", notificationRoutes);

// Unknown routes.
app.use((req, res) => {
  res.status(404).json({
    error: "Route not found",
  });
});

// Centralized error handling.
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      error: "Invalid JSON",
    });
  }

  if (err.type === "entity.too.large") {
    return res.status(413).json({
      error: "Request too large",
    });
  }

  const status =
    Number(err.status) >= 400 &&
    Number(err.status) < 500
      ? Number(err.status)
      : 500;

  if (status === 500) {
    console.error(err);
  }

  return res.status(status).json({
    error:
      status === 500
        ? "Something went wrong"
        : "Bad request",
  });
});

export default app;
