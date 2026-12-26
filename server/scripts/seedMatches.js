import "dotenv/config";
import mongoose from "mongoose";
import Match from "../src/models/Match.js";
import { ensureDemoRoster } from "../src/services/roster.js";

try {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is missing");
  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: "krikbuzz_live",
    serverSelectionTimeoutMS: 10000,
  });

  const demo = new Match({
    _id: "demo",
    title: "Demo Match",
    teams: ["Chennai Challengers", "Mumbai Mavericks"],
    status: "live",
  });
  await demo.validate();

  // Safe to run again: an existing demo match is left as it is
  await Match.updateOne({ _id: "demo" }, { $setOnInsert: demo.toObject() }, { upsert: true });
  await ensureDemoRoster();
  console.log("Demo match ready");
} catch (err) {
  console.error("Seeding failed:", err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
