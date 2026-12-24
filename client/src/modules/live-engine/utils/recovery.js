import { isValidBall } from "./delivery.js";

// Merges two delivery lists by seq, drops invalid items and duplicates,
// and returns a list in seq order. The newer copy of a delivery wins.
export function mergeBalls(existing = [], incoming = []) {
  const bySeq = new Map();
  for (const ball of existing ?? []) {
    if (!isValidBall(ball)) continue;
    bySeq.set(ball.seq, ball);
  }
  for (const ball of incoming ?? []) {
    if (!isValidBall(ball)) continue;
    const previous = bySeq.get(ball.seq);
    bySeq.set(ball.seq, previous ? { ...previous, ...ball } : ball);
  }
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
}
