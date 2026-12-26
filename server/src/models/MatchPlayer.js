import mongoose from "mongoose";

const matchPlayerSchema = new mongoose.Schema(
  {
    matchId: { type: String, ref: "Match", required: true, trim: true, minlength: 1, maxlength: 40 },
    playerId: { type: String, required: true, trim: true, minlength: 1, maxlength: 60 },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 60 },
    team: { type: String, required: true, trim: true, minlength: 1, maxlength: 40 },
    role: { type: String, enum: ["Batter", "Bowler", "All-rounder", "Wicketkeeper"], default: "Batter" },
    playingStatus: { type: String, enum: ["playing", "substitute", "not_playing"], default: "playing" },
  },
  { timestamps: true, versionKey: false }
);

matchPlayerSchema.index({ matchId: 1, playerId: 1 }, { unique: true });
matchPlayerSchema.index({ matchId: 1 });

const MatchPlayer =
  mongoose.models.MatchPlayer || mongoose.model("MatchPlayer", matchPlayerSchema);

export default MatchPlayer;