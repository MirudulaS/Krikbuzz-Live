// Display helpers for values the backend does not send directly.
// Cricket rules live here, once, and are tested.

export function totalBalls(oversPerInnings = 20) {
  return (Number.isInteger(oversPerInnings) ? oversPerInnings : 20) * 6;
}

export function ballsRemaining(card, oversPerInnings = 20) {
  const total = totalBalls(oversPerInnings);
  const bowled = card && Number.isInteger(card.legalBalls) ? card.legalBalls : 0;
  return Math.max(0, total - bowled);
}

export function runsNeeded(card, target) {
  if (!card || !Number.isInteger(target)) return null;
  return Math.max(0, target - card.runs);
}

export function requiredRunRate(card, target, oversPerInnings = 20) {
  if (!card || !Number.isInteger(target)) return null;
  const remaining = ballsRemaining(card, oversPerInnings);
  if (remaining <= 0) return null;
  return Number(((Math.max(0, target - card.runs) * 6) / remaining).toFixed(2));
}

// Result text for a completed match. Team 0 bats first, team 1 chases.
export function matchResult(match, scores, complete = true) {
  if (!complete || !match || !Array.isArray(match.teams) || match.teams.length !== 2) return null;
  const first = scores?.[1];
  const second = scores?.[2];
  if (!first || !second || !Number.isInteger(first.runs) || !Number.isInteger(second.runs)) return null;

  const [firstTeam, secondTeam] = match.teams;
  if (second.runs > first.runs) {
    const wicketsLeft = 10 - (second.wickets ?? 0);
    if (wicketsLeft > 0) return `${secondTeam} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? "" : "s"}`;
    return `${secondTeam} won`;
  }
  if (second.runs === first.runs) return "Match tied";
  const margin = first.runs - second.runs;
  return `${firstTeam} won by ${margin} run${margin === 1 ? "" : "s"}`;
}
