import { isValidScore, normalizeMatch } from "./validate.js";
import { matchResult } from "./cricketDisplay.js";

// Builds the data a match card shows from the list entry and its detail response.
export function buildMatchCard({ match, detail, running = null }) {
  const normalized = normalizeMatch(match) ?? normalizeMatch(detail?.match);
  if (!normalized) return null;

  const live = detail?.live ?? null;
  const innings = live?.innings === 2 ? 2 : 1;
  const batting = typeof live?.batting === "string" ? live.batting : normalized.teams[innings - 1];
  const bowling = typeof live?.bowling === "string" ? live.bowling : normalized.teams[2 - innings];
  const score = live && isValidScore(live.score) ? live.score : null;
  const complete = Boolean(live?.complete) || normalized.status === "completed";
  const phase = complete ? "completed" : normalized.status === "upcoming" ? "upcoming" : "live";
  const target = Number.isInteger(live?.target) ? live.target : null;

  let result = null;
  if (phase === "completed" && score && target !== null) {
    // The backend sends the current innings card and the target for the chase.
    result = matchResult(normalized, { 1: { runs: target - 1, wickets: 0 }, 2: score }, true);
  }

  return {
    id: normalized.id,
    title: normalized.title,
    teams: normalized.teams,
    oversPerInnings: normalized.oversPerInnings,
    phase,
    innings,
    batting,
    bowling,
    score,
    target,
    complete,
    running: typeof running === "boolean" ? running : null,
    result,
  };
}
