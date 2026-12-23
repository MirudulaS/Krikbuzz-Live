import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 50 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "A valid email is required"],
    },
    passwordHash: { type: String, required: true, select: false }, // hidden unless asked for
    role: { type: String, enum: ["fan", "admin"], default: "fan" },
  },
  { timestamps: true }
);

export default mongoose.model("User", userSchema);