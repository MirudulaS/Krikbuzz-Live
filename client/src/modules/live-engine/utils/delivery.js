
const EXTRA_TYPES = new Set(["none", "wide", "noball", "bye", "legbye"]);

const WICKETS_ALLOWED = {
  none: new Set(["bowled", "caught", "lbw", "runout", "stumped"]),
  wide: new Set(["stumped", "runout"]),
  noball: new Set(["runout"]),
  bye: new Set(["runout"]),
  legbye: new Set(["runout"]),
};

const isWholeNumber = (value, min, max) =>
  Number.isSafeInteger(value) && value >= min && value <= max;

const isValidName = (value) =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.trim().length <= 60;

// Validates a delivery from the REST API or a WebSocket "ball" event.
// These rules mirror server/src/utils/cricket.js and models/Ball.js.
export function isValidBall(ball) {
  if (!ball || typeof ball !== "object" || Array.isArray(ball)) return false;

  if (
    typeof ball.matchId !== "string" ||
    !ball.matchId.trim() ||
    ball.matchId.trim().length > 40
  ) {
    return false;
  }

  if (!isWholeNumber(ball.seq, 1, Number.MAX_SAFE_INTEGER)) return false;
  if (!isWholeNumber(ball.cycle, 1, Number.MAX_SAFE_INTEGER)) return false;
  if (ball.innings !== 1 && ball.innings !== 2) return false;
  if (!isWholeNumber(ball.over, 0, 49)) return false;
  if (!isWholeNumber(ball.ball, 0, 6)) return false;

  if (!isValidName(ball.batter) || !isValidName(ball.bowler)) return false;
  if (!isWholeNumber(ball.runs, 0, 6)) return false;

  // Match the backend schema defaults when extras are absent.
  if (
    ball.extras !== undefined &&
    ball.extras !== null &&
    (typeof ball.extras !== "object" || Array.isArray(ball.extras))
  ) {
    return false;
  }

  const extraType = ball.extras?.type ?? "none";
  const extraRuns = ball.extras?.runs ?? 0;

  if (!EXTRA_TYPES.has(extraType)) return false;
  if (!isWholeNumber(extraRuns, 0, 7)) return false;

  // Extra-run combinations must follow the backend cricket rules.
  if (extraType === "none" && extraRuns !== 0) return false;
  if (extraType !== "none" && extraRuns < 1) return false;

  if (
    ["wide", "bye", "legbye"].includes(extraType) &&
    ball.runs !== 0
  ) {
    return false;
  }

  // The backend calculates legal from the extra type.
  const expectedLegal = extraType !== "wide" && extraType !== "noball";

  if (typeof ball.legal !== "boolean" || ball.legal !== expectedLegal) {
    return false;
  }

  // Legal deliveries complete ball 1–6.
  // Wides and no-balls retain the current ball number, 0–5.
  if (expectedLegal) {
    if (!isWholeNumber(ball.ball, 1, 6)) return false;
  } else {
    if (!isWholeNumber(ball.ball, 0, 5)) return false;
  }

  // Validate optional wicket information.
  if (
    ball.wicket !== undefined &&
    ball.wicket !== null &&
    (typeof ball.wicket !== "object" || Array.isArray(ball.wicket))
  ) {
    return false;
  }

  const wicketKind = ball.wicket?.kind;
  const playerOut = ball.wicket?.playerOut;

  if (wicketKind) {
    if (!WICKETS_ALLOWED[extraType]?.has(wicketKind)) return false;
    if (!isValidName(playerOut)) return false;
  } else if (playerOut) {
    return false;
  }

  if (
    playerOut !== undefined &&
    playerOut !== null &&
    typeof playerOut !== "string"
  ) {
    return false;
  }

  if (
    ball.commentary !== undefined &&
    (typeof ball.commentary !== "string" || ball.commentary.length > 300)
  ) {
    return false;
  }

  return true;
}

// Visual classification from backend fields only.
// Commentary text is never used to determine delivery type.
export function deliveryKind(ball) {
  if (ball?.wicket?.kind) return "wicket";

  const extraType = ball?.extras?.type ?? "none";

  if (extraType !== "none") return "extra";
  if (ball?.runs === 6) return "six";
  if (ball?.runs === 4) return "four";
  if (ball?.runs > 0) return "runs";

  return "dot";
}

export function deliveryRuns(ball) {
  return (ball?.runs ?? 0) + (ball?.extras?.runs ?? 0);
}

export function extraLabel(type) {
  if (type === "wide") return "Wide";
  if (type === "noball") return "No ball";
  if (type === "bye") return "Bye";
  if (type === "legbye") return "Leg bye";

  return "";
}

export function deliveryBadge(ball) {
  const kind = deliveryKind(ball);

  if (kind === "wicket") return "W";
  if (kind === "six") return "6";
  if (kind === "four") return "4";

  if (kind === "extra") {
    const type = ball.extras?.type;

    if (type === "wide") return "wd";
    if (type === "noball") return "nb";
    if (type === "bye") return "b";
    if (type === "legbye") return "lb";

    return "ex";
  }

  if (kind === "dot") return "•";

  return String(deliveryRuns(ball));
}

export function wicketLabel(kind) {
  if (kind === "runout") return "run out";
  return kind ?? "out";
}

export function deliveryLabel(ball) {
  const kind = deliveryKind(ball);

  if (kind === "wicket") return "Wicket";
  if (kind === "six") return "Six";
  if (kind === "four") return "Four";
  if (kind === "extra") return extraLabel(ball.extras?.type) || "Extra";
  if (kind === "dot") return "Dot ball";

  const runs = deliveryRuns(ball);

  return `${runs} run${runs === 1 ? "" : "s"}`;
}
