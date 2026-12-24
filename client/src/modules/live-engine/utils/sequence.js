// Classifies a backend delivery against the last processed seq and cycle.
// seq only increases; a finished cycle starts a new cycle with seq carrying on.
export function classifyBall(ball, { lastSeq = 0, cycle = 1 } = {}) {
  if (!ball || typeof ball !== "object") return "ignore";
  if (ball.cycle < cycle) return "stale";
  if (ball.seq <= lastSeq) return "duplicate";
  if (ball.cycle > cycle) return "new-cycle";
  if (ball.seq === lastSeq + 1) return "next";
  return "gap";
}
