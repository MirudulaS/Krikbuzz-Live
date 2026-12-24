const MATCH_STATUSES = new Set(["upcoming", "live", "completed"]);
const ID_PATTERN = /^[a-z0-9-]{1,40}$/;

export function isValidMatch(match) {
  if (!match || typeof match !== "object") return false;
  const status = match.status ?? "upcoming";
  return Boolean(
    typeof match.id === "string" &&
      ID_PATTERN.test(match.id) &&
      typeof match.title === "string" &&
      match.title.trim() &&
      Array.isArray(match.teams) &&
      match.teams.length === 2 &&
      match.teams.every((t) => typeof t === "string" && t.trim()) &&
      MATCH_STATUSES.has(status),
  );
}

export function normalizeMatch(match) {
  if (!isValidMatch(match)) return null;
  const overs = Number.isInteger(match.oversPerInnings) && match.oversPerInnings >= 1 && match.oversPerInnings <= 50
    ? match.oversPerInnings
    : 20;
  return {
    id: match.id,
    title: match.title.trim(),
    teams: [match.teams[0].trim(), match.teams[1].trim()],
    oversPerInnings: overs,
    status: match.status ?? "upcoming",
    simulating: Boolean(match.simulating),
    createdAt: match.createdAt ?? null,
    updatedAt: match.updatedAt ?? null,
  };
}

// Backend scorecard shape: runs, batRuns, extraRuns, wickets, legalBalls, overs, runRate
export function isValidScore(score) {
  return Boolean(
    score &&
      typeof score === "object" &&
      Number.isInteger(score.runs) &&
      score.runs >= 0 &&
      Number.isInteger(score.wickets) &&
      score.wickets >= 0 &&
      score.wickets <= 10 &&
      Number.isInteger(score.legalBalls) &&
      score.legalBalls >= 0 &&
      typeof score.overs === "string" &&
      typeof score.runRate === "number" &&
      Number.isFinite(score.runRate),
  );
}
