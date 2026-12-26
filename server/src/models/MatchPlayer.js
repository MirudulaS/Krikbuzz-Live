import mongoose from "mongoose";

export const PLAYER_ROLES = ["Batter", "Bowler", "All-rounder", "Wicketkeeper"];
export const PLAYING_STATUSES = ["playing", "substitute", "not_playing"];

const matchPlayerSchema = new mongoose.Schema(
  {
    matchId: { type: String, ref: "Match", required: true, trim: true, minlength: 1, maxlength: 40 },
    playerId: { type: String, required: true, trim: true, minlength: 1, maxlength: 60 },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 60 },
    team: { type: String, required: true, trim: true, minlength: 1, maxlength: 40 },
    role: { type: String, enum: PLAYER_ROLES, default: "Batter" },
    playingStatus: { type: String, enum: PLAYING_STATUSES, default: "playing" },
    imageUrl: { type: String, trim: true, maxlength: 500, default: "" },
    // Soft-removal: inactive players stay in the database for historical records.
    active: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false }
);

matchPlayerSchema.index({ matchId: 1, playerId: 1 }, { unique: true });
matchPlayerSchema.index({ matchId: 1 });
matchPlayerSchema.index({ matchId: 1, active: 1 });

const MatchPlayer =
  mongoose.models.MatchPlayer || mongoose.model("MatchPlayer", matchPlayerSchema);

export default MatchPlayer;
