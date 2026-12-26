import mongoose from "mongoose";

const favouriteSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    matchId: { type: String, ref: "Match", required: true, trim: true, minlength: 1, maxlength: 40 },
    playerId: { type: String, required: true, trim: true, minlength: 1, maxlength: 60 },
  },
  { timestamps: true, versionKey: false }
);

favouriteSchema.index({ userId: 1, matchId: 1, playerId: 1 }, { unique: true });
favouriteSchema.index({ userId: 1, matchId: 1 });
favouriteSchema.index({ matchId: 1, playerId: 1 });

const Favourite =
  mongoose.models.Favourite || mongoose.model("Favourite", favouriteSchema);

export default Favourite;