// Display helpers for leaderboard data. Ranks, points and accuracy come from
// the backend. The frontend only formats them for readers.

export const PAGE_SIZE = 10;

const isPlainObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

export function isLeaderboardEntry(value) {
  return (
    isPlainObject(value) &&
    Number.isInteger(value.rank) &&
    value.rank >= 1 &&
    typeof value.userId === "string" &&
    value.userId.length > 0 &&
    typeof value.name === "string" &&
    typeof value.points === "number" &&
    Number.isFinite(value.points) &&
    Number.isInteger(value.correct) &&
    value.correct >= 0 &&
    Number.isInteger(value.total) &&
    value.total >= 0 &&
    (value.accuracy === null ||
      (typeof value.accuracy === "number" && Number.isFinite(value.accuracy)))
  );
}

export function isLeaderboardPagination(value) {
  return (
    isPlainObject(value) &&
    Number.isInteger(value.page) &&
    value.page >= 1 &&
    Number.isInteger(value.limit) &&
    value.limit >= 1 &&
    Number.isInteger(value.total) &&
    value.total >= 0 &&
    Number.isInteger(value.totalPages) &&
    value.totalPages >= 0
  );
}

// No evaluated predictions means no accuracy. Show a dash, not 0%.
export function accuracyLabel(entry) {
  if (
    !entry ||
    !Number.isInteger(entry.total) ||
    entry.total <= 0 ||
    typeof entry.accuracy !== "number" ||
    !Number.isFinite(entry.accuracy)
  ) {
    return "—";
  }
  return `${entry.accuracy}%`;
}

export function isCurrentUser(entry, userId) {
  return Boolean(userId && entry && String(entry.userId) === String(userId));
}

// The backend gives equal ranks to tied fans. This only checks the backend
// values so the table can show a "Tied" note next to each shared rank.
export function hasSharedRank(entries, index) {
  const rank = entries[index]?.rank;
  if (rank === undefined) return false;
  const prev = entries[index - 1];
  const next = entries[index + 1];
  return (prev && prev.rank === rank) || (next && next.rank === rank) || false;
}
