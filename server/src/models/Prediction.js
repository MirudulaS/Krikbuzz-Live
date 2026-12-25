import mongoose from "mongoose";

// Runs scored in one over
export const BUCKETS = ["0-5", "6-10", "11+"];

const predictionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    matchId: { type: String, ref: "Match", required: true },
    cycle: { type: Number, required: true, min: 1 },
    innings: { type: Number, required: true, enum: [1, 2] },
    over: { type: Number, required: true, min: 0, max: 49 }, // 0 = first over
    bucket: { type: String, required: true, enum: BUCKETS },
    status: { type: String, enum: ["pending", "scored", "void"], default: "pending" },
    points: { type: Number, default: 0, min: 0 },
    actualRuns: { type: Number },
  },
  { timestamps: true, versionKey: false }
);

// One prediction per user per over, enforced by the database
predictionSchema.index({ userId: 1, matchId: 1, cycle: 1, innings: 1, over: 1 }, { unique: true });
predictionSchema.index({ matchId: 1, status: 1 });
// Overall leaderboard: scored predictions grouped by user
predictionSchema.index({ status: 1, userId: 1 });

export default mongoose.models.Prediction || mongoose.model("Prediction", predictionSchema);
