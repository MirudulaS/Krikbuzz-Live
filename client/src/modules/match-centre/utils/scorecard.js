// Same cricket rules as server/src/utils/scorecard.js.
// Used only when the backend scorecard is not part of a delivery (replayed balls).
// The backend scorecard is always used when it is present.
export const isLegalExtra = (type = "none") => type !== "wide" && type !== "noball";

export function computeScorecard(balls = []) {
  let batRuns = 0;
  let extraRuns = 0;
  let wickets = 0;
  let legalBalls = 0;

  for (const ball of balls ?? []) {
    if (!ball || typeof ball !== "object") continue;
    batRuns += Number.isFinite(ball.runs) ? ball.runs : 0;
    extraRuns += Number.isFinite(ball.extras?.runs) ? ball.extras.runs : 0;
    if (ball.wicket?.kind) wickets += 1;
    const legal = typeof ball.legal === "boolean" ? ball.legal : isLegalExtra(ball.extras?.type);
    if (legal) legalBalls += 1;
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

export function computeInningsScores(balls = []) {
  const scores = { 1: null, 2: null };
  for (const innings of [1, 2]) {
    const list = (balls ?? []).filter((b) => b && b.innings === innings);
    if (list.length) scores[innings] = computeScorecard(list);
  }
  return scores;
}
