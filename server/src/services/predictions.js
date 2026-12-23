import Ball from "../models/Ball.js";
import Prediction, { BUCKETS } from "../models/Prediction.js";
import { replay } from "./engine.js";

export const bucketOf = (runs) =>
  BUCKETS[runs <= 5 ? 0 : runs <= 10 ? 1 : 2];

// 10 for the exact bucket, 3 for a neighbouring one
export function pointsFor(picked, runs) {
  const distance = Math.abs(BUCKETS.indexOf(picked) - BUCKETS.indexOf(bucketOf(runs)));
  return distance === 0 ? 10 : distance === 1 ? 3 : 0;
}

// The next over that has not started. "balls" are the saved balls of the current cycle.
export function openOver(balls, oversPerInnings, cycle = 1) {
  const state = replay(balls, oversPerInnings, cycle);
  if (state.complete) return { cycle: state.cycle + 1, innings: 1, over: 0 };

  let over = Math.floor(state.legalBalls / 6);
  const started = balls.some((b) => b.innings === state.innings && b.over === over);
  if (started) over += 1;
  if (over < oversPerInnings) return { cycle: state.cycle, innings: state.innings, over };
  return state.innings === 1
    ? { cycle: state.cycle, innings: 2, over: 0 }
    : { cycle: state.cycle + 1, innings: 1, over: 0 };
}

export async function currentWindow(match) {
  const last = await Ball.findOne({ matchId: match._id }).sort({ seq: -1 }).lean();
  const balls = last
    ? await Ball.find({ matchId: match._id, cycle: last.cycle }).sort({ seq: 1 }).lean()
    : [];
  return openOver(balls, match.oversPerInnings, last?.cycle ?? 1);
}

const position = (x) => x.cycle * 1000 + x.innings * 100 + x.over;

// What happened to one over: null while it is still being bowled
export function overResult(target, overBalls, last) {
  const legal = overBalls.filter((b) => b.legal).length;
  const movedOn = last && position(last) > position(target);
  if (legal < 6 && !movedOn) return null;
  if (!overBalls.length) return { status: "void" }; // the innings ended before this over

  return {
    status: "scored",
    runs: overBalls.reduce((sum, b) => sum + b.runs + (b.extras?.runs ?? 0), 0),
    startedAt: overBalls[0].createdAt,
  };
}

// Scores every finished over that still has pending predictions. Safe to run any number of times,
// so anything missed during a restart is picked up after the next ball.
const settling = new Set(); // one run per match at a time
export async function settle(matchId) {
  if (settling.has(matchId)) return 0;
  settling.add(matchId);
  try {
    const pending = await Prediction.find({ matchId, status: "pending" }).lean();
    if (!pending.length) return 0;
    const last = await Ball.findOne({ matchId }).sort({ seq: -1 }).lean();
    const results = new Map();
    let count = 0;

    for (const p of pending) {
      const key = `${p.cycle}-${p.innings}-${p.over}`;
      if (!results.has(key)) {
        const target = { cycle: p.cycle, innings: p.innings, over: p.over };
        const balls = await Ball.find({ matchId, ...target }).sort({ seq: 1 }).lean();
        results.set(key, overResult(target, balls, last));
      }
      const result = results.get(key);
      if (!result) continue;

      // A prediction saved after the over's first ball arrived too late
      const late = result.status === "scored" && p.createdAt >= result.startedAt;
      const update =
        result.status === "void" || late
          ? { status: "void", points: 0 }
          : { status: "scored", points: pointsFor(p.bucket, result.runs), actualRuns: result.runs };
      await Prediction.updateOne({ _id: p._id, status: "pending" }, { $set: update });
      count += 1;
    }
    return count;
  } finally {
    settling.delete(matchId);
  }
}
