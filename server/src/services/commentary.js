import { askLLM, llmEnabled } from "./llm.js";

const LINES = {
  dot: ["Dot ball. Tight line and length.", "Defended, no run.", "Beaten! No run.", "Straight to the fielder."],
  1: ["Worked away for a single.", "Pushed into the gap, one run.", "Quick single taken."],
  2: ["Two runs, well judged.", "Into the deep, they come back for two."],
  3: ["Excellent running, three taken."],
  4: ["FOUR! Beautifully timed.", "FOUR! Pierces the field.", "FOUR! Races away to the rope."],
  6: ["SIX! That is huge.", "SIX! High and handsome.", "SIX! Clean out of the ground."],
};

const HOW = { bowled: "bowled", caught: "caught", lbw: "lbw", runout: "run out", stumped: "stumped" };

// Always available and always true to the ball. "n" picks a variant.
export function templateCommentary(ball, n = 0) {
  const type = ball.extras?.type ?? "none";
  const extra = ball.extras?.runs ?? 0;
  const who = `${ball.bowler} to ${ball.batter}`;
  const plural = (count) => `${count} run${count === 1 ? "" : "s"}`;

  if (ball.wicket?.kind) {
    return `${who}: OUT! ${ball.wicket.playerOut} is ${HOW[ball.wicket.kind]}.`;
  }
  if (type === "wide") return `${who}: Wide ball, ${plural(extra)}.`;
  if (type === "noball") return `${who}: No ball! ${plural(extra + ball.runs)} from it.`;
  if (type === "bye") return `${who}: ${plural(extra)} in byes.`;
  if (type === "legbye") return `${who}: ${plural(extra)} in leg byes.`;

  const options = LINES[ball.runs === 0 ? "dot" : ball.runs] ?? [`${plural(ball.runs)}.`];
  return `${who}: ${options[n % options.length]}`;
}

// Rejects LLM lines that could contradict the ball
export function isSafeLine(line, ball) {
  if (!line || line.length > 200 || /[\n\d<>{}]|https?:/i.test(line)) return false;
  if (ball.wicket?.kind) return !/\b(four|six|boundary)\b/i.test(line);
  if (/\b(out|wicket|bowled|caught|stumped|lbw)\b/i.test(line)) return false;
  if (ball.runs === 4) return !/\bsix\b/i.test(line);
  if (ball.runs === 6) return !/\bfour\b/i.test(line);
  return true;
}

// Free LLM quotas are small, so only big moments are rewritten, spaced out and capped per day
let lastCall = 0;
let day = "";
let used = 0;

export function wantsLLM(ball, now = Date.now()) {
  const big = Boolean(ball.wicket?.kind) || (ball.extras?.type === "none" && ball.runs >= 4);
  if (!big || !llmEnabled()) return false;
  const today = new Date(now).toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    used = 0;
  }
  const cap = Number(process.env.LLM_COMMENTARY_PER_DAY ?? 200);
  if (used >= cap || now - lastCall < 20000) return false;
  used += 1;
  lastCall = now;
  return true;
}

const SYSTEM =
  "You are a cricket commentator. Rewrite the given line as one lively sentence under 25 words. " +
  "Keep the same event and names. Do not add scores, numbers, statistics or other events. Reply with the sentence only.";

export async function llmCommentary(ball) {
  const line = await askLLM(SYSTEM, ball.commentary, { timeoutMs: 8000 });
  return isSafeLine(line, ball) ? line : null;
}
