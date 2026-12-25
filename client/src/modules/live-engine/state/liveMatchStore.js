
import { computeScorecard } from "../../match-centre/utils/scorecard.js";
import { isValidScore, normalizeMatch } from "../../match-centre/utils/validate.js";
import { isValidBall } from "../utils/delivery.js";
import { classifyBall } from "../utils/sequence.js";
import { mergeBalls } from "../utils/recovery.js";

export function createLiveState() {
  return {
    matchId: null,
    match: null,
    running: false,
    loading: false,
    error: null,
    connection: "idle",
    cycle: 1,
    innings: 1,
    complete: false,
    batting: null,
    bowling: null,
    striker: null,
    nonStriker: null,
    target: null,
    balls: [],
    scores: { 1: null, 2: null },
    lastSeq: 0,
    lastContiguousSeq: 0,
    lastBallSeq: 0,
    authScore: null,
    authInnings: null,
  };
}

function withScores(state) {
  const scores = { 1: null, 2: null };

  for (const innings of [1, 2]) {
    const list = state.balls.filter(
      (ball) => ball.cycle === state.cycle && ball.innings === innings,
    );

    if (list.length) scores[innings] = computeScorecard(list);
  }

  // The backend score summary for the current innings is authoritative.
  if (state.authScore && state.authInnings === state.innings) {
    scores[state.innings] = state.authScore;
  }

  return scores;
}

function withMatchFields(state) {
  const match = state.match;
  const teams = match?.teams ?? [];
  const innings = state.innings === 2 ? 2 : 1;

  return {
    ...state,
    innings,
    batting: state.batting ?? teams[innings - 1] ?? null,
    bowling: state.bowling ?? teams[2 - innings] ?? null,
  };
}

// Advances only through a continuous sequence of known deliveries.
function advanceContiguousSeq(currentSeq, balls) {
  const sequences = new Set(
    (balls ?? [])
      .filter(isValidBall)
      .map((ball) => ball.seq),
  );

  let nextSeq = currentSeq;

  while (sequences.has(nextSeq + 1)) {
    nextSeq += 1;
  }

  return nextSeq;
}

// Builds the live state from GET /api/matches/:id,
// simulator status and the current cycle balls.
export function buildLoadedState(
  matchId,
  { detail, running = false, balls = [] } = {},
) {
  const match = normalizeMatch(detail?.match);

  if (!match) {
    throw new Error("The server sent unexpected match data.");
  }

  const live = detail?.live ?? null;
  const base = createLiveState();

  base.matchId = matchId;
  base.match = match;
  base.running = Boolean(running);
  base.connection = "connecting";

  if (!live) {
    base.batting = match.teams[0];
    base.bowling = match.teams[1];
    return base;
  }

  const cycle =
    Number.isInteger(live.cycle) && live.cycle >= 1
      ? live.cycle
      : 1;

  const currentBalls = mergeBalls(
    [],
    (balls ?? []).filter((ball) => ball.cycle === cycle),
  );

  base.cycle = cycle;
  base.innings = live.innings === 2 ? 2 : 1;
  base.complete = Boolean(live.complete);
  base.batting =
    typeof live.batting === "string"
      ? live.batting
      : match.teams[base.innings - 1];

  base.bowling =
    typeof live.bowling === "string"
      ? live.bowling
      : match.teams[2 - base.innings];

  base.striker =
    typeof live.striker === "string" ? live.striker : null;

  base.nonStriker =
    typeof live.nonStriker === "string" ? live.nonStriker : null;

  base.target = Number.isInteger(live.target) ? live.target : null;
  base.balls = currentBalls;

  // The initial server snapshot provides an authoritative sequence baseline.
  base.lastSeq = Math.max(
    Number.isSafeInteger(live.lastSeq) ? live.lastSeq : 0,
    currentBalls.at(-1)?.seq ?? 0,
  );

  base.lastContiguousSeq = base.lastSeq;
  base.lastBallSeq = currentBalls.at(-1)?.seq ?? 0;

  if (isValidScore(live.score)) {
    base.authScore = live.score;
    base.authInnings = base.innings;
  }

  base.scores = withScores(base);

  return base;
}

function mightComplete(state) {
  if (state.complete || state.innings !== 2) return false;

  const card = state.scores[2];
  if (!card) return false;

  const overs = state.match?.oversPerInnings ?? 20;

  if (card.wickets >= 10) return true;
  if (card.legalBalls >= overs * 6) return true;

  return state.target !== null && card.runs >= state.target;
}

// Applies one validated WebSocket ball to the state.
// Returns { state, outcome, previousLastSeq, needsReconcile }.
export function ingestBall(state, rawBall) {
  const ignored = {
    state,
    outcome: "ignore",
    previousLastSeq: state.lastSeq,
    needsReconcile: false,
  };

  if (
    !state.matchId ||
    !rawBall ||
    typeof rawBall !== "object" ||
    Array.isArray(rawBall)
  ) {
    return ignored;
  }

  if (rawBall.type !== "ball") return ignored;
  if (rawBall.matchId !== state.matchId) return ignored;
  if (!isValidBall(rawBall)) return ignored;

  const outcome = classifyBall(rawBall, {
    lastSeq: state.lastSeq,
    cycle: state.cycle,
  });

  if (outcome === "duplicate" || outcome === "stale") {
    return {
      state,
      outcome,
      previousLastSeq: state.lastSeq,
      needsReconcile: false,
    };
  }

  const previousLastSeq = state.lastSeq;
  const summaryScore = isValidScore(rawBall.score)
    ? rawBall.score
    : null;


  let working = state;

  if (outcome === "new-cycle") {
    const teams = state.match?.teams ?? [];

    working = {
      ...state,
      cycle: rawBall.cycle,
      innings: rawBall.innings,
      complete: false,
      balls: [],
      scores: { 1: null, 2: null },
      authScore: null,
      authInnings: null,
      target: null,
      batting: teams[rawBall.innings - 1] ?? null,
      bowling: teams[2 - rawBall.innings] ?? null,
      striker: null,
      nonStriker: null,
    };
  }

  const ball = { ...rawBall };

  delete ball.type;
  delete ball.score;
  delete ball.target;

  const cycleBalls = working.balls.filter(
    (item) => item.cycle === working.cycle,
  );

  const balls = mergeBalls(cycleBalls, [ball]);

  // A gap means this delivery cannot advance the safe reconnect cursor.
  // A normal next delivery can advance it by one.
  // A new-cycle delivery follows the same global sequence.
  const lastContiguousSeq =
    outcome === "gap"
      ? working.lastContiguousSeq
      : advanceContiguousSeq(working.lastContiguousSeq, [ball]);

  let next = {
    ...working,
    balls,
    lastSeq: Math.max(working.lastSeq, ball.seq),
    lastContiguousSeq,
    lastBallSeq: ball.seq,
  };

  const inningsChanged = ball.innings !== working.innings;

  if (inningsChanged) {
    const teams = working.match?.teams ?? [];

    next.innings = ball.innings;
    next.batting = teams[ball.innings - 1] ?? null;
    next.bowling = teams[2 - ball.innings] ?? null;
    next.striker = null;
    next.nonStriker = null;

    if (ball.innings === 1) {
      next.target = null;
    }
  }

  if (summaryScore) {
    next.authScore = summaryScore;
    next.authInnings = ball.innings;
  }

  // Apply authoritative match metadata sent by the backend.
if (typeof rawBall.batting === "string" && rawBall.batting.trim()) {
  next.batting = rawBall.batting;
}

if (typeof rawBall.bowling === "string" && rawBall.bowling.trim()) {
  next.bowling = rawBall.bowling;
}

// Explicit null means there is currently no batter in that position.
if (typeof rawBall.striker === "string" && rawBall.striker.trim()) {
  next.striker = rawBall.striker;
} else if (rawBall.striker === null) {
  next.striker = null;
}

if (
  typeof rawBall.nonStriker === "string" &&
  rawBall.nonStriker.trim()
) {
  next.nonStriker = rawBall.nonStriker;
} else if (rawBall.nonStriker === null) {
  next.nonStriker = null;
}

// Accept null as an intentional target reset.
if (
  Object.prototype.hasOwnProperty.call(rawBall, "target") &&
  (rawBall.target === null ||
    (Number.isSafeInteger(rawBall.target) && rawBall.target > 0))
) {
  next.target = rawBall.target;
}

if (typeof rawBall.complete === "boolean") {
  next.complete = rawBall.complete;
}

  next = withMatchFields(next);
  next.scores = withScores(next);

  if (
    next.innings === 2 &&
    next.target === null &&
    next.scores[1]
  ) {
    next.target = next.scores[1].runs + 1;
  }

  const needsReconcile =
    outcome === "new-cycle" ||
    outcome === "gap" ||
    inningsChanged ||
    mightComplete(next);

  return {
    state: next,
    outcome,
    previousLastSeq,
    needsReconcile,
  };
}

// Merges deliveries fetched from REST recovery into the active cycle.
export function mergeRecoveredState(state, incoming = []) {
  const valid = (incoming ?? [])
    .filter(isValidBall)
    .filter((ball) => ball.cycle === state.cycle);

  if (valid.length === 0) return state;

  const balls = mergeBalls(state.balls, valid);
  const latestBallSeq = balls.at(-1)?.seq ?? 0;

  const next = {
    ...state,
    balls,
    lastSeq: Math.max(state.lastSeq, latestBallSeq),
    lastContiguousSeq: advanceContiguousSeq(
      state.lastContiguousSeq,
      balls,
    ),
    lastBallSeq: latestBallSeq,
  };

  next.scores = withScores(next);

  return next;
}

// Reconciles the live state with the authoritative match detail response.
export function applyReconcile(
  state,
  { detail, running = null, cycleBalls = [] } = {},
) {
  const match = normalizeMatch(detail?.match);

  if (!match) return state;

  const base = {
    ...state,
    match,
    running: typeof running === "boolean" ? running : state.running,
    connection: state.connection,
  };

  const live = detail?.live ?? null;

  if (!live) return base;

  const liveCycle =
    Number.isInteger(live.cycle) && live.cycle >= 1
      ? live.cycle
      : state.cycle;

  const liveLastSeq = Number.isSafeInteger(live.lastSeq)
    ? live.lastSeq
    : state.lastSeq;

  // Ignore delayed responses from an older simulation cycle.
  if (liveCycle < state.cycle) {
    return state;
  }

  // Ignore stale metadata from an older sequence in the same cycle.
  if (
    liveCycle === state.cycle &&
    liveLastSeq < state.lastSeq
  ) {
    return state;
  }

  // Rebuild only when the server reports a genuinely newer cycle.
  if (liveCycle > state.cycle) {
    const rebuilt = buildLoadedState(state.matchId, {
      detail,
      running: base.running,
      balls: cycleBalls,
    });

    rebuilt.connection = state.connection;

    // Keep the safe cursor separate from the highest observed sequence.
    rebuilt.lastSeq = Math.max(
      rebuilt.lastSeq,
      state.lastSeq,
      liveLastSeq,
    );

    rebuilt.lastContiguousSeq = Math.max(
      state.lastContiguousSeq,
      rebuilt.lastContiguousSeq,
    );

    return rebuilt;
  }

  const liveInnings = live.innings === 2 ? 2 : 1;

  // Define balls before using them in the next state object.
  const balls = cycleBalls.length
    ? mergeBalls(
        state.balls,
        cycleBalls.filter((ball) => ball.cycle === liveCycle),
      )
    : state.balls;

  let next = {
    ...base,
    cycle: liveCycle,
    innings: liveInnings,
    complete: Boolean(live.complete),
    batting:
      typeof live.batting === "string"
        ? live.batting
        : match.teams[liveInnings - 1],

    bowling:
      typeof live.bowling === "string"
        ? live.bowling
        : match.teams[2 - liveInnings],

    striker:
      typeof live.striker === "string" ? live.striker : null,

    nonStriker:
      typeof live.nonStriker === "string"
        ? live.nonStriker
        : null,

    target: Number.isInteger(live.target) ? live.target : null,
    balls,
    lastSeq: Math.max(
      state.lastSeq,
      liveLastSeq,
      balls.at(-1)?.seq ?? 0,
    ),

    lastContiguousSeq: advanceContiguousSeq(
      state.lastContiguousSeq,
      balls,
    ),

    lastBallSeq: balls.at(-1)?.seq ?? 0,
  };

  if (isValidScore(live.score)) {
    next.authScore = live.score;
    next.authInnings = liveInnings;
  } else {
    next.authScore = null;
    next.authInnings = null;
  }

  next = withMatchFields(next);
  next.scores = withScores(next);

  return next;
}

export function updateCommentaryState(state, seq, commentary) {
  let changed = false;

  const balls = state.balls.map((ball) => {
    if (ball.seq !== seq || ball.commentary === commentary) {
      return ball;
    }

    changed = true;

    return { ...ball, commentary };
  });

  return changed ? { ...state, balls } : state;
}

// Observable store. Components subscribe with useLiveSelector.
let state = createLiveState();
const listeners = new Set();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

function commit(next) {
  if (next === state) return;

  state = next;
  notify();
}

export const liveStore = {
  getState: () => state,

  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  reset() {
    state = createLiveState();
    notify();
  },

  startLoading(matchId) {
    state = {
      ...createLiveState(),
      matchId,
      loading: true,
      connection: "connecting",
    };

    notify();
  },

  setLoaded(nextState) {
    state = nextState;
    notify();
  },

  setError(message) {
    state = { ...state, loading: false, error: message };
    notify();
  },

  setConnection(connection) {
    if (state.connection === connection) return;
    commit({ ...state, connection });
  },

  setRunning(running) {
    if (state.running === running) return;
    commit({ ...state, running });
  },

  ingestBall(rawBall) {
    const result = ingestBall(state, rawBall);

    if (result.state !== state) {
      state = result.state;
      notify();
    }

    return result;
  },

  mergeRecovered(incoming) {
    commit(mergeRecoveredState(state, incoming));
  },

  applyReconcile(payload) {
    commit(applyReconcile(state, payload));
  },

  updateCommentary(seq, commentary) {
    commit(updateCommentaryState(state, seq, commentary));
  },
};