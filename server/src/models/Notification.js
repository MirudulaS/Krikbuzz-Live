import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    notificationId: { type: String, required: true, trim: true, maxlength: 200 },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    matchId: { type: String, ref: "Match", required: true, trim: true, minlength: 1, maxlength: 40 },
    playerId: { type: String, required: true, trim: true, minlength: 1, maxlength: 60 },
    playerName: { type: String, trim: true, maxlength: 60, default: "" },
    playerRole: { type: String, trim: true, maxlength: 20, default: "" },
    playerTeam: { type: String, trim: true, maxlength: 40, default: "" },
    eventType: {
      type: String,
      enum: [
        "enters_batting",
        "starts_bowling",
        "four",
        "six",
        "fifty",
        "hundred",
        "dismissed",
        "bowler_wicket",
      ],
      required: true,
    },
    title: { type: String, trim: true, maxlength: 120, default: "" },
    seq: { type: Number, required: true, min: 1 },
    timestamp: { type: Date, required: true },
    message: { type: String, required: true, maxlength: 200 },
    read: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false }
);

// One saved notification per user and event. Different followers of the same
// player each get their own row with the same stable notificationId.
notificationSchema.index({ userId: 1, notificationId: 1 }, { unique: true });
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, read: 1 });
notificationSchema.index({ matchId: 1, playerId: 1 });

const Notification =
  mongoose.models.Notification || mongoose.model("Notification", notificationSchema);

export default Notification;
