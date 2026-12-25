import { describe, it, expect } from "vitest";
import { classifyBall } from "../modules/live-engine/utils/sequence.js";
import {
  deliveryBadge,
  deliveryKind,
  deliveryRuns,
  isValidBall,
} from "../modules/live-engine/utils/delivery.js";
import { mergeBalls } from "../modules/live-engine/utils/recovery.js";
import {
  applyReconcile,
  buildLoadedState,
  ingestBall,
  mergeRecoveredState,
  updateCommentaryState,
} from "../modules/live-engine/state/liveMatchStore.js";
import { computeScorecard } from "../modules/match-centre/utils/scorecard.js";
import { ballData, liveFromBalls, DEMO_MATCH } from "./helpers.jsx";

const wsBall = (seq, overrides = {}) => ({ ...ballData(seq, overrides), type: "ball", ...overrides });

function loaded(balls = []) {
  const detail = { match: DEMO_MATCH, live: liveFromBalls(balls) };
  return buildLoadedState("demo", { detail, running: true, balls });
}

describe("M3 sequence classification", () => {
  it("separates new, duplicate, gap, stale and new-cycle events", () => {
    const base = { lastSeq: 102, cycle: 1 };
    expect(classifyBall({ seq: 103, cycle: 1 }, base)).toBe("next");
    expect(classifyBall({ seq: 102, cycle: 1 }, base)).toBe("duplicate");
    expect(classifyBall({ seq: 100, cycle: 1 }, base)).toBe("duplicate");
    expect(classifyBall({ seq: 105, cycle: 1 }, base)).toBe("gap");
    expect(classifyBall({ seq: 99, cycle: 0 }, base)).toBe("stale");
    expect(classifyBall({ seq: 103, cycle: 2 }, base)).toBe("new-cycle");
    expect(classifyBall(null, base)).toBe("ignore");
  });
});

describe("M3 delivery validation and classification", () => {
  it("accepts a valid backend delivery and rejects malformed data", () => {
    expect(isValidBall(ballData(1))).toBe(true);
    expect(isValidBall(ballData(1, { extras: { type: "wide", runs: 1 }, legal: false }))).toBe(true);
    expect(isValidBall({ ...ballData(1), seq: 0 })).toBe(false);
    expect(isValidBall({ ...ballData(1), innings: 3 })).toBe(false);
    expect(isValidBall({ ...ballData(1), runs: 9 })).toBe(false);
    expect(isValidBall({ ...ballData(1), legal: "yes" })).toBe(false);
    expect(isValidBall({ ...ballData(1), extras: { type: "six", runs: 1 } })).toBe(false);
    expect(isValidBall({ ...ballData(1), wicket: { kind: "hitwicket", playerOut: "A" } })).toBe(false);
    expect(isValidBall({ ...ballData(1), matchId: "" })).toBe(false);
  });

  it("classifies deliveries from backend fields only", () => {
    expect(deliveryKind(ballData(1))).toBe("dot");
    expect(deliveryKind(ballData(1, { runs: 1 }))).toBe("runs");
    expect(deliveryKind(ballData(1, { runs: 4 }))).toBe("four");
    expect(deliveryKind(ballData(1, { runs: 6 }))).toBe("six");
    expect(deliveryKind(ballData(1, { extras: { type: "wide", runs: 1 }, legal: false }))).toBe("extra");
    expect(deliveryKind(ballData(1, { extras: { type: "noball", runs: 1 }, runs: 2, legal: false }))).toBe("extra");
    expect(
      deliveryKind(ballData(1, { runs: 4, wicket: { kind: "runout", playerOut: "Arjun Rao" } })),
    ).toBe("wicket");
    expect(deliveryRuns(ballData(1, { runs: 2, extras: { type: "noball", runs: 1 }, legal: false }))).toBe(3);
    expect(deliveryBadge(ballData(1, { runs: 6 }))).toBe("6");
    expect(deliveryBadge(ballData(1, { runs: 4 }))).toBe("4");
    expect(deliveryBadge(ballData(1, { extras: { type: "wide", runs: 1 }, legal: false }))).toBe("wd");
    expect(deliveryBadge(ballData(1, { wicket: { kind: "bowled", playerOut: "Arjun Rao" } }))).toBe("W");
    expect(deliveryBadge(ballData(1))).toBe("•");
  });
});

describe("M3 recovery merge", () => {
  it("merges by seq, removes duplicates and invalid items, and keeps order", () => {
    const merged = mergeBalls(
      [ballData(3, { commentary: "old" }), ballData(1)],
      [ballData(5), ballData(3, { commentary: "updated" }), ballData(4), { bad: true }],
    );
    expect(merged.map((b) => b.seq)).toEqual([1, 3, 4, 5]);
    expect(merged.find((b) => b.seq === 3).commentary).toBe("updated");
  });
});

it("ignores stale reconciliation from the same cycle", () => {
  const initialBalls = [
    ballData(1, { ball: 1 }),
    ballData(2, { ball: 2 }),
  ];

  const state = buildLoadedState("demo", {
    detail: {
      match: DEMO_MATCH,
      live: liveFromBalls(initialBalls, {
        cycle: 1,
        striker: "Current Batter",
      }),
    },
    running: true,
    balls: initialBalls,
  });

  const latestBall = wsBall(3, {
    ball: 3,
    runs: 4,
  });

  const updated = ingestBall(state, latestBall).state;

  const staleBalls = [
    ballData(1, { ball: 1 }),
    ballData(2, { ball: 2 }),
  ];

  const staleDetail = {
    match: DEMO_MATCH,
    live: liveFromBalls(staleBalls, {
      cycle: 1,
      striker: "Old Batter",
    }),
  };

  const next = applyReconcile(updated, {
    detail: staleDetail,
    running: false,
  });

  expect(next.lastSeq).toBe(3);
  expect(next.striker).toBe("Current Batter");
  expect(next.balls.map((ball) => ball.seq)).toEqual([1, 2, 3]);
});

describe("M3 live state", () => {
  it("builds state from detail and current cycle balls", () => {
    const balls = [ballData(1, { runs: 4 }), ballData(2, { runs: 1 })];
    const state = loaded(balls);
    expect(state.match.id).toBe("demo");
    expect(state.lastSeq).toBe(2);
    expect(state.lastBallSeq).toBe(2);
    expect(state.scores[1].runs).toBe(5);
    expect(state.batting).toBe("Chennai Challengers");
    expect(state.bowling).toBe("Mumbai Mavericks");
    expect(state.striker).toBe("Arjun Rao");
    expect(state.balls).toHaveLength(2);
  });


  it("builds a safe state when no ball has been bowled", () => {
    const state = buildLoadedState("demo", {
      detail: { match: { ...DEMO_MATCH, status: "upcoming" }, live: null },
      running: false,
      balls: [],
    });
    expect(state.lastSeq).toBe(0);
    expect(state.scores).toEqual({ 1: null, 2: null });
    expect(state.batting).toBe("Chennai Challengers");
    expect(state.bowling).toBe("Mumbai Mavericks");
  });

  it("updates match information from every live ball event", () => {
    const state = loaded([ballData(1), ballData(2)]);

    const first = ingestBall(
      state,
      wsBall(3, {
        ball: 3,
        batting: "Chennai Challengers",
        bowling: "Mumbai Mavericks",
        striker: "Arjun Rao",
        nonStriker: "Vikram Iyer",
        target: null,
        complete: false,
      }),
    );

    expect(first.state.striker).toBe("Arjun Rao");
    expect(first.state.nonStriker).toBe("Vikram Iyer");
    expect(first.state.batting).toBe("Chennai Challengers");
    expect(first.state.bowling).toBe("Mumbai Mavericks");
    expect(first.state.target).toBeNull();
    expect(first.state.complete).toBe(false);

    const second = ingestBall(
      first.state,
      wsBall(4, {
        ball: 4,
        batting: "Chennai Challengers",
        bowling: "Mumbai Mavericks",
        striker: "Vikram Iyer",
        nonStriker: "Arjun Rao",
        target: null,
        complete: false,
      }),
    );

    expect(second.state.striker).toBe("Vikram Iyer");
    expect(second.state.nonStriker).toBe("Arjun Rao");
    expect(second.state.lastSeq).toBe(4);
    expect(second.state.batting).toBe("Chennai Challengers");
    expect(second.state.bowling).toBe("Mumbai Mavericks");
  });



  it("ignores duplicates, stale cycles, other matches and invalid payloads", () => {
    const state = loaded([ballData(1), ballData(2)]);
    expect(ingestBall(state, wsBall(2)).outcome).toBe("duplicate");
    expect(ingestBall(state, wsBall(2)).state).toBe(state);
    expect(ingestBall(state, wsBall(3, { cycle: 0 })).outcome).toBe("ignore");
    expect(ingestBall(state, wsBall(3, { matchId: "other" })).outcome).toBe("ignore");
    expect(ingestBall(state, { ...wsBall(3), runs: 99 }).outcome).toBe("ignore");
    expect(ingestBall(state, { ...wsBall(3), type: "chat" }).outcome).toBe("ignore");

    // A valid ball from an older cycle is stale.
    const cycleState = ingestBall(state, wsBall(3, { cycle: 2, ball: 3 })).state;
    expect(cycleState.cycle).toBe(2);
    expect(ingestBall(cycleState, wsBall(4, { cycle: 1, ball: 4 })).outcome).toBe("stale");
  });

  it("detects a sequence gap and keeps the recovered deliveries in order", () => {
    const state = loaded([ballData(1), ballData(2)]);
    const ball5 = ballData(5, { ball: 5, commentary: "Delivery 5" });
    const score = computeScorecard([ballData(1), ballData(2), ballData(3), ballData(4), ball5]);
    const result = ingestBall(state, wsBall(5, { score }));

    expect(result.outcome).toBe("gap");
    expect(result.previousLastSeq).toBe(2);
    expect(result.needsReconcile).toBe(true);
    expect(result.state.lastSeq).toBe(5);
    expect(result.state.balls.map((b) => b.seq)).toEqual([1, 2, 5]);
    expect(result.state.scores[1].runs).toBe(score.runs);

    const recovered = mergeRecoveredState(result.state, [ballData(4), ballData(3), ballData(5)]);
    expect(recovered.balls.map((b) => b.seq)).toEqual([1, 2, 3, 4, 5]);
    expect(recovered.scores[1]).toEqual(computeScorecard(recovered.balls));
  });

    it("keeps the reconnect cursor behind a gap until recovery fills it", () => {
    const state = loaded([ballData(1), ballData(2)]);

    expect(state.lastContiguousSeq).toBe(2);

    // Sequence 3 is missing, but sequence 4 arrives.
    const gap = ingestBall(
      state,
      wsBall(4, { ball: 4 }),
    );

    expect(gap.outcome).toBe("gap");

    // We have observed sequence 4, but cannot safely reconnect from 4.
    expect(gap.state.lastSeq).toBe(4);
    expect(gap.state.lastContiguousSeq).toBe(2);

    // REST recovery fills the missing sequence.
    const recovered = mergeRecoveredState(gap.state, [
      ballData(3, { ball: 3 }),
    ]);

    expect(recovered.balls.map((ball) => ball.seq)).toEqual([1, 2, 3, 4]);
    expect(recovered.lastSeq).toBe(4);
    expect(recovered.lastContiguousSeq).toBe(4);
  });
    it("updates the latest-ball sequence after REST recovery", () => {
    const state = loaded([ballData(1), ballData(2)]);

    expect(state.lastBallSeq).toBe(2);

    const recovered = mergeRecoveredState(state, [
      ballData(4, { ball: 4 }),
      ballData(3, { ball: 3 }),
    ]);

    expect(recovered.balls.map((b) => b.seq)).toEqual([1, 2, 3, 4]);
    expect(recovered.lastSeq).toBe(4);
    expect(recovered.lastBallSeq).toBe(4);
  });

  it("does not treat replayed balls from another cycle as current", () => {
    const state = loaded([ballData(1), ballData(2)]);
    const next = mergeRecoveredState(state, [ballData(3, { cycle: 2 })]);
    expect(next).toBe(state);
  });

  it("handles a new simulation cycle with a higher cycle number", () => {
    const state = loaded([ballData(1), ballData(2)]);
    const newBall = ballData(3, { cycle: 2, commentary: "New cycle first ball" });
    const result = ingestBall(state, wsBall(3, { cycle: 2, score: computeScorecard([newBall]) }));

    expect(result.outcome).toBe("new-cycle");
    expect(result.needsReconcile).toBe(true);
    expect(result.state.cycle).toBe(2);
    expect(result.state.balls.map((b) => b.seq)).toEqual([3]);
    expect(result.state.lastSeq).toBe(3);
    expect(result.state.scores[1].runs).toBe(0);
  });

  it("moves to the second innings, sets the target and flags a likely finish", () => {
    const first = [ballData(1, { runs: 4 }), ballData(2, { runs: 2 })];
    const state = loaded(first);

    const secondInnings = ballData(3, { innings: 2, runs: 0 });
    const switched = ingestBall(state, wsBall(3, { innings: 2, score: computeScorecard([secondInnings]), target: 7 }));
    expect(switched.outcome).toBe("next");
    expect(switched.needsReconcile).toBe(true);
    expect(switched.state.innings).toBe(2);
    expect(switched.state.target).toBe(7);
    expect(switched.state.batting).toBe("Mumbai Mavericks");
    expect(switched.state.bowling).toBe("Chennai Challengers");
    expect(switched.state.scores[1].runs).toBe(6);

    const winningBall = ballData(4, { innings: 2, runs: 6 });
    const won = ingestBall(switched.state, wsBall(4, {
      innings: 2,
      runs: 6,
      score: computeScorecard([secondInnings, winningBall]),
      target: 7,
    }));
    expect(won.state.scores[2].runs).toBe(6);
    expect(won.needsReconcile).toBe(false);

    const finalBall = ballData(5, { innings: 2, runs: 1 });
    const finished = ingestBall(won.state, wsBall(5, {
      innings: 2,
      runs: 1,
      score: computeScorecard([secondInnings, winningBall, finalBall]),
      target: 7,
    }));
    expect(finished.needsReconcile).toBe(true); // target reached: confirm with the backend
  });

  it("reconciles authoritative fields on the same cycle", () => {
    const state = loaded([ballData(1, { runs: 4 }), ballData(2, { runs: 1 })]);
    const detail = {
      match: DEMO_MATCH,
      live: {
        ...liveFromBalls([ballData(1, { runs: 4 }), ballData(2, { runs: 1 })]),
        striker: "Rohan Das",
        nonStriker: "Vikram Iyer",
        complete: false,
      },
    };
    const next = applyReconcile(state, { detail, running: false });
    expect(next.running).toBe(false);
    expect(next.striker).toBe("Rohan Das");
    expect(next.balls).toHaveLength(2);
    expect(next.scores[1].runs).toBe(5);
  });


    it("updates the latest-ball sequence after same-cycle reconciliation", () => {
    const state = loaded([ballData(1), ballData(2)]);
    const recoveredBalls = [
      ballData(3, { ball: 3 }),
      ballData(4, { ball: 4 }),
    ];

    const detail = {
      match: DEMO_MATCH,
      live: {
        ...liveFromBalls(recoveredBalls),
        lastSeq: 4,
      },
    };

    const next = applyReconcile(state, {
      detail,
      running: true,
      cycleBalls: recoveredBalls,
    });

    expect(next.balls.map((b) => b.seq)).toEqual([1, 2, 3, 4]);
    expect(next.lastSeq).toBe(4);
    expect(next.lastBallSeq).toBe(4);
  });

  it("ignores reconciliation from an older cycle", () => {
    const currentBalls = [
      ballData(10, { cycle: 2, ball: 1 }),
      ballData(11, { cycle: 2, ball: 2 }),
    ];

    const state = buildLoadedState("demo", {
      detail: {
        match: DEMO_MATCH,
        live: liveFromBalls(currentBalls, { cycle: 2 }),
      },
      running: true,
      balls: currentBalls,
    });

    const oldBall = ballData(5, { cycle: 1, ball: 5 });

    const detail = {
      match: DEMO_MATCH,
      live: liveFromBalls([oldBall], { cycle: 1 }),
    };

    const next = applyReconcile(state, {
      detail,
      running: false,
    });

    expect(next.cycle).toBe(2);
    expect(next.lastSeq).toBe(11);
    expect(next.balls.map((ball) => ball.seq)).toEqual([10, 11]);
  });

  it("rebuilds state when reconciliation reports a new cycle", () => {
    const state = loaded([ballData(1), ballData(2)]);
    const newBall = ballData(10, { cycle: 2, runs: 6, ball: 1 });
    const detail = { match: DEMO_MATCH, live: liveFromBalls([newBall], { cycle: 2 }) };
    const next = applyReconcile(state, { detail, running: true, cycleBalls: [newBall] });
    expect(next.cycle).toBe(2);
    expect(next.balls.map((b) => b.seq)).toEqual([10]);
    expect(next.lastSeq).toBe(10);
    expect(next.scores[1].runs).toBe(6);
  });

  it("updates commentary for one delivery", () => {
    const state = loaded([ballData(1), ballData(2)]);
    const next = updateCommentaryState(state, 2, "Improved line");
    expect(next.balls.find((b) => b.seq === 2).commentary).toBe("Improved line");
    expect(updateCommentaryState(next, 2, "Improved line")).toBe(next);
    expect(updateCommentaryState(next, 99, "Nope")).toBe(next);
  });
});
