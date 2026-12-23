import mongoose from "mongoose";
import { ballProblems, isLegal } from "../utils/cricket.js";

const whole = [Number.isSafeInteger, "{PATH} must be a whole number"];
const name = { type: String, trim: true, maxlength: 60 };

const ballSchema = new mongoose.Schema(
  {
    matchId: { type: String, ref: "Match", required: true, trim: true, minlength: 1, maxlength: 40 },
    seq: { type: Number, required: true, min: 1, validate: whole }, // only ever increases, never resets
    cycle: { type: Number, default: 1, min: 1, validate: whole }, // which loop of the demo match
    innings: { type: Number, required: true, enum: [1, 2] },
    over: { type: Number, required: true, min: 0, max: 49, validate: whole }, // 0 = first over
    ball: { type: Number, required: true, min: 0, max: 6, validate: whole }, // legal balls completed in this over, including this one
    legal: { type: Boolean, required: true }, // false for wides and no-balls; worked out, never trusted from input
    batter: { ...name, required: true },
    bowler: { ...name, required: true },
    runs: { type: Number, default: 0, min: 0, max: 6, validate: whole }, // off the bat
    extras: {
      type: { type: String, enum: ["none", "wide", "noball", "bye", "legbye"], default: "none" },
      runs: { type: Number, default: 0, min: 0, max: 7, validate: whole },
    },
    wicket: {
      kind: { type: String, enum: ["bowled", "caught", "lbw", "runout", "stumped"] },
      playerOut: name,
    },
    commentary: { type: String, default: "", maxlength: 300 },
  },
  { timestamps: true, versionKey: false }
);

// Work out "legal" and reject impossible combinations, such as a wide with runs off the bat
ballSchema.pre("validate", function () {
  this.legal = isLegal(this.extras?.type);
  for (const p of ballProblems(this)) this.invalidate(p.path, p.message);
});

// Stops duplicate balls and makes "every ball after seq" fast
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });

const Ball =
  mongoose.models.Ball || mongoose.model("Ball", ballSchema);

export default Ball;