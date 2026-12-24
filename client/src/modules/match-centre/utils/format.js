export function teamAbbrev(name = "") {
  const words = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "—";
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words
    .slice(0, 3)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

export function inningsLabel(innings) {
  if (innings === 1) return "1st innings";
  if (innings === 2) return "2nd innings";
  return "—";
}

export function matchPhase(match, complete = false) {
  if (complete || match?.status === "completed") return "completed";
  if (match?.status === "live") return "live";
  return "upcoming";
}

export function phaseLabel(phase) {
  if (phase === "live") return "Live";
  if (phase === "completed") return "Completed";
  return "Upcoming";
}

export function filterLabel(value) {
  if (value === "live") return "Live";
  if (value === "upcoming") return "Upcoming";
  if (value === "completed") return "Completed";
  return "All";
}

export function scoreLine(card) {
  if (!card) return "—";
  return `${card.runs}/${card.wickets}`;
}

export function oversLine(card) {
  if (!card) return "—";
  return `${card.overs} overs`;
}
