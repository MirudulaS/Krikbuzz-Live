import { EventEmitter } from "node:events";
import Match from "../models/Match.js";
import Ball from "../models/Ball.js";
import { replay, nextDelivery, targetOf } from "./engine.js";
import { templateCommentary } from "./commentary.js";
import { computeScorecard } from "../utils/scorecard.js";

export const INTERVAL_MS = 2500;

// The live feed (next stage) listens here. "ball" is emitted only after a successful save.
export const events = new EventEmitter();

// matchId -> { timer, inFlight }. One loop per match in this process.
const loops = new Map();

export const isRunning = (matchId) => loops.has(matchId);

// Older cycles are removed so an endless demo does not fill a free database. 0 keeps everything.
function keepCycles() {
  const raw = process.env.KEEP_CYCLES;
  const n = Number(raw);
  if (raw === "0") return 0;
  return raw && Number.isInteger(n) && n >= 2 ? n : 100;
}

// Latest saved ball and the state of its cycle
async function load(match) {
  const last = await Ball.findOne({ matchId: match._id }).sort({ seq: -1 }).lean();
  const balls = last
    ? await Ball.find({ matchId: match._id, cycle: last.cycle }).sort({ seq: 1 }).lean()
    : [];
  const state = replay(balls, match.oversPerInnings, last?.cycle ?? 1);
  return { last, balls, state };
}

// Generates, validates and saves one delivery

export async function playBall(matchId, rng) {
  const match = await Match.findById(matchId).lean();
  if (!match) throw new Error(`Match not found: ${matchId}`);

  let { last, balls, state } = await load(match);
  const newCycle = state.complete;

  if (newCycle) {
    state = replay([], match.oversPerInnings, state.cycle + 1);
  }

  const delivery = nextDelivery(state, rng);
  const seq = (last?.seq ?? 0) + 1;

  const ball = await Ball.create({
    ...delivery,
    commentary: templateCommentary(delivery, seq),
    matchId,
    seq,
  });

  const saved = ball.toObject();
  delete saved._id;

  // Reconstruct the authoritative state after this delivery.
  const cycleBalls = [...(newCycle ? [] : balls), saved];
  const updatedState = replay(
    cycleBalls,
    match.oversPerInnings,
    state.cycle,
  );

  const inningsBalls = cycleBalls.filter(
    (item) => item.innings === updatedState.innings,
  );

  const summary = {
    score: computeScorecard(inningsBalls),
    target: targetOf(updatedState),
    cycle: updatedState.cycle,
    innings: updatedState.innings,
    complete: updatedState.complete,
    batting: match.teams[updatedState.innings - 1],
    bowling: match.teams[2 - updatedState.innings],
    striker: updatedState.striker,
    nonStriker: updatedState.nonStriker,
  };

  events.emit("ball", saved, summary);

  if (newCycle && keepCycles()) {
    await Ball.deleteMany({
      matchId,
      cycle: { $lte: state.cycle - keepCycles() },
    });
  }

  return saved;
}


function schedule(matchId, loop, delay) {
  loop.timer = setTimeout(() => {
    const startedAt = Date.now();
    loop.inFlight = playBall(matchId)
      .catch((err) => {
        // 11000: another instance saved this seq first. The next tick reloads and carries on.
        if (err.code !== 11000) console.error(`Simulator (${matchId}):`, err.message);
      })
      .finally(() => {
        // The next tick is scheduled only after this one ends, so ticks never overlap
        if (loops.get(matchId) === loop) {
          schedule(matchId, loop, Math.max(0, INTERVAL_MS - (Date.now() - startedAt)));
        }
      });
  }, delay);
}

// Returns false if this match is already running
export function startLoop(matchId) {
  if (loops.has(matchId)) return false;
  const loop = { timer: null, inFlight: null };
  loops.set(matchId, loop);
  schedule(matchId, loop, INTERVAL_MS);
  return true;
}

export async function stopLoop(matchId) {
  const loop = loops.get(matchId);
  if (!loop) return false;
  loops.delete(matchId);
  clearTimeout(loop.timer);
  await loop.inFlight;
  return true;
}

// Server shutdown: stops the loops but keeps the saved "simulating" flag, so they resume
export async function stopAll() {
  await Promise.all([...loops.keys()].map(stopLoop));
}

// Admin actions. The flag is saved so the choice survives a restart.
export async function start(matchId) {
  await Match.updateOne({ _id: matchId }, { $set: { simulating: true, status: "live" } });
  startLoop(matchId);
}

export async function stop(matchId) {
  await Match.updateOne({ _id: matchId }, { $set: { simulating: false } });
  await stopLoop(matchId);
}

// On boot: restart matches that were running. "demo" runs unless an admin stopped it.
export async function resume() {
  const matches = await Match.find({
    $or: [{ simulating: true }, { _id: "demo", simulating: { $ne: false } }],
  }).lean();
  for (const match of matches) startLoop(match._id);
  return matches.map((m) => m._id);
}

export async function status(match) {
  const { last, balls, state } = await load(match);
  const innings = last?.innings ?? 1;
  return {
    running: isRunning(match._id),
    lastSeq: last?.seq ?? 0,
    cycle: state.cycle,
    innings,
    complete: state.complete,
    target: targetOf(state),
    score: computeScorecard(balls.filter((b) => b.innings === innings)),
  };
}
