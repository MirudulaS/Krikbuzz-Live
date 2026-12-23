// Cricket rules in one place. The Ball model and the simulator both use this file.

export const isLegal = (extraType = "none") => extraType !== "wide" && extraType !== "noball";

// Which dismissals are possible on each kind of delivery
const WICKETS_ALLOWED = {
  none: ["bowled", "caught", "lbw", "runout", "stumped"],
  wide: ["stumped", "runout"],
  noball: ["runout"],
  bye: ["runout"],
  legbye: ["runout"],
};

// Returns a list of { path, message }. An empty list means the delivery is valid.
export function ballProblems(b) {
  const problems = [];
  const add = (path, message) => problems.push({ path, message });

  const type = b.extras?.type ?? "none";
  const extraRuns = b.extras?.runs ?? 0;
  const batRuns = b.runs ?? 0;
  const legal = isLegal(type);

  // An unknown type would break the wicket lookup below, so stop here
  if (!Object.hasOwn(WICKETS_ALLOWED, type)) {
    add("extras.type", `Unknown extra type: ${type}`);
    return problems;
  }

  for (const [path, value] of [["runs", batRuns], ["extras.runs", extraRuns]]) {
    if (!Number.isInteger(value) || value < 0) add(path, `${path} must be a whole number, 0 or more`);
  }

  if (batRuns > 6) add("runs", "Runs off the bat cannot be more than 6");
  if (extraRuns > 7) add("extras.runs", "Extras cannot be more than 7 on one delivery");

  if (type === "none" && extraRuns !== 0) add("extras.runs", "Extra runs need an extra type");
  if (type !== "none" && extraRuns < 1) add("extras.runs", `A ${type} must give at least 1 extra run`);
  if (["wide", "bye", "legbye"].includes(type) && batRuns !== 0) {
    add("runs", `A ${type} cannot have runs off the bat`);
  }

  // "ball" counts legal deliveries completed in the over, including this one
  if (
        !Number.isInteger(b.ball) ||
        (legal && (b.ball < 1 || b.ball > 6)) ||
        (!legal && (b.ball < 0 || b.ball > 5))
        ) {
        add(
            "ball",
            legal
            ? "A legal delivery must be ball 1 to 6"
            : `A ${type} must keep the current ball number (0 to 5)`
        );
    }

  const kind = b.wicket?.kind;
  const out = b.wicket?.playerOut;
  if (kind) {
    if (!WICKETS_ALLOWED[type]?.includes(kind)) add("wicket.kind", `${kind} is not possible on a ${type}`);
    if (typeof out !== "string" || !out.trim()) {
    add("wicket.playerOut", "Say which batter is out");
  }
  } else if (out) {
        add("wicket.kind", "A dismissal needs a kind");
  }

  return problems;
}
