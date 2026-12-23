import { isLegal } from "./cricket.js";

// Builds the scoreboard from stored balls. Only legal deliveries count towards overs.
export function computeScorecard(balls = []) {
  let batRuns = 0;
  let extraRuns = 0;
  let wickets = 0;
  let legalBalls = 0;

  for (const b of balls ?? []) {
    batRuns += b.runs ?? 0;
    extraRuns += b.extras?.runs ?? 0;
    if (b.wicket?.kind) wickets += 1;
    if (b.legal ?? isLegal(b.extras?.type)) legalBalls += 1;
  }

  const runs = batRuns + extraRuns;
  return {
    runs,
    batRuns,
    extraRuns,
    wickets,
    legalBalls,
    overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
    runRate: legalBalls ? Number(((runs * 6) / legalBalls).toFixed(2)) : 0,
  };
}

// One scorecard per innings, keyed by innings number
export function computeInningsScorecards(balls = []) {
  const byInnings = {};
  for (const b of balls ?? []) (byInnings[b.innings] ??= []).push(b);
  return Object.fromEntries(Object.entries(byInnings).map(([i, list]) => [i, computeScorecard(list)]));
}