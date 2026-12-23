import mongoose from "mongoose";

const teamName = {
  type: String,
  required: true,
  trim: true,
  minlength: 1,
  maxlength: 40
};

const matchSchema = new mongoose.Schema(
  {
    // A readable id such as "demo", so /api/matches/demo works
    _id: { type: String, trim: true, required : true,  match: [/^[a-z0-9-]{1,40}$/, "Match id: lowercase letters, digits and hyphens"] },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 100 },
    teams: {
      type: [teamName],
      validate: [
        (t) => t.length === 2 && new Set(t.map((n) => n.toLowerCase())).size === 2,
        "A match needs exactly two different teams",
      ],
    },
    oversPerInnings: {
      type: Number,
      default: 20,
      min: 1,
      max: 50,
      validate: [Number.isInteger, "oversPerInnings must be a whole number"],
    },
    simulating: { type: Boolean }, // set by the admin start and stop actions
    status: { type: String, enum: ["upcoming", "live", "completed"], default: "upcoming" },
  },
  { timestamps: true, versionKey: false }
);

const Match =
  mongoose.models.Match || mongoose.model("Match", matchSchema);

export default Match;