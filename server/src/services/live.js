// What happens after a ball is saved: deliver it, score predictions, improve the commentary
import Ball from "../models/Ball.js";
import Match from "../models/Match.js";
import { events } from "./simulator.js";
import { processBall } from "./idols.js";
import { publish, publishBall, watchers } from "./hub.js";
import { settle } from "./predictions.js";
import { wantsLLM, llmCommentary } from "./commentary.js";

export async function onBall(ball, summary) {
  publishBall(ball, summary);

  // Favourite player event detection runs after the ball is published.
  try {
    const match = await Match.findById(ball.matchId).lean();
    if (match) await processBall(ball, match);
  } catch (err) {
    console.error("Idol event detection:", err.message);
  }

  const settled = await settle(ball.matchId);
  if (settled) publish(ball.matchId, { type: "leaderboard", matchId: ball.matchId });

  // The ball has already gone out, so a slow or failed LLM delays nothing
  if (watchers(ball.matchId) && wantsLLM(ball)) {
    const commentary = await llmCommentary(ball);
    if (commentary) {
      await Ball.updateOne({ matchId: ball.matchId, seq: ball.seq }, { $set: { commentary } });
      publish(ball.matchId, { type: "commentary", matchId: ball.matchId, seq: ball.seq, commentary });
    }
  }
}

export function startLive() {
  events.on("ball", (ball, summary) => {
    onBall(ball, summary).catch((err) => console.error("After-ball tasks:", err.message));
  });
}
