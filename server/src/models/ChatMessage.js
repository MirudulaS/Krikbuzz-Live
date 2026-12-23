import mongoose from "mongoose";

const chatSchema = new mongoose.Schema(
  {
    matchId: { type: String, ref: "Match", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, maxlength: 50 }, // copied, so reading needs no user lookup
    text: { type: String, required: true, trim: true, minlength: 1, maxlength: 300 },
    deleted: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false }
);

chatSchema.index({ matchId: 1, createdAt: -1 });

export default mongoose.models.ChatMessage || mongoose.model("ChatMessage", chatSchema);
