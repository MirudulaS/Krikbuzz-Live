import "dotenv/config";
import mongoose from "mongoose";
import app from "./app.js";
import User from "./models/User.js";
import Match from "./models/Match.js";
import Ball from "./models/Ball.js";
import * as simulator from "./services/simulator.js";

async function start() {
  for (const key of ["MONGODB_URI", "JWT_SECRET"]) {
    if (!process.env[key]) throw new Error(`Missing environment variable: ${key}`);
  }
  // Without this, the deployed frontend would be blocked by CORS
  if (process.env.NODE_ENV === "production" && !process.env.CLIENT_URL) {
    throw new Error("Set CLIENT_URL to your frontend URL in production");
  }
  const secret = process.env.JWT_SECRET;
  if (secret.length < 32 || secret.startsWith("replace_")) {
    throw new Error("JWT_SECRET must be a random value of at least 32 characters");
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: "krikbuzz_live",
    serverSelectionTimeoutMS: 10000,
  });
  console.log("MongoDB connected");

  // Build the unique indexes before accepting traffic
  await Promise.all([User.init(), Match.init(), Ball.init()]);

  const resumed = await simulator.resume();
  if (resumed.length) console.log(`Simulator running: ${resumed.join(", ")}`);

  const port = process.env.PORT || 5000;
  const server = app.listen(port, () => console.log(`Server running on port ${port}`));
  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down`);
    const force = setTimeout(() => process.exit(1), 10000);
    force.unref();
    const stopped = simulator.stopAll(); // let a ball being saved finish
    server.close(async () => {
      await stopped;
      await mongoose.disconnect();
      process.exit(0);
    });
    server.closeIdleConnections?.();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  server.on("error", (err) => {
    console.error("Server error:", err.message);
    process.exit(1);
  });
}

start().catch((err) => {
  console.error("Startup failed:", err.message);
  process.exit(1);
});