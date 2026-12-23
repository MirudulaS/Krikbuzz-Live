import { test } from "node:test";
import assert from "node:assert/strict";
import { SQUADS, initialState, applyBall, replay, nextDelivery, targetOf } from "../src/services/engine.js";
import { computeScorecard } from "../src/utils/scorecard.js";
import { ballProblems } from "../src/utils/cricket.js";
import Ball from "../src/models/Ball.js";

// Repeatable random numbers
const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function playMatch(seed, overs = 20) {
  const rng = seeded(seed);
  const state = initialState(1);
  const balls = [];
  while (!state.complete) {
    const ball = nextDelivery(state, rng);
    balls.push(ball);
    applyBall(state, ball, overs);
    assert.ok(balls.length < 1000, "match never ended");
  }
  return { balls, state };
}

const delivery = (o = {}) => ({ innings: 1, runs: 0, extras: { type: "none", runs: 0 }, ...o });
const [a, b, c] = SQUADS[0];

test("200 full matches contain only valid deliveries and follow the rules", () => {
  const seen = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    const { balls } = playMatch(seed);
    for (const ball of balls) {
      assert.deepEqual(ballProblems(ball), []);
      seen.add(ball.extras.type).add(ball.wicket?.kind).add(`run${ball.runs}`);
    }
    const [first, second] = [1, 2].map((i) => computeScorecard(balls.filter((x) => x.innings === i)));
    for (const card of [first, second]) {
      assert.ok(card.wickets <= 10);
      assert.ok(card.legalBalls <= 120);
    }
    assert.ok(first.wickets === 10 || first.legalBalls === 120);
    assert.ok(second.wickets === 10 || second.legalBalls === 120 || second.runs > first.runs);
  }
  for (const v of ["wide", "noball", "bye", "legbye", "bowled", "caught", "lbw", "runout", "stumped",
    "run0", "run1", "run2", "run3", "run4", "run6"]) {
    assert.ok(seen.has(v), `never generated: ${v}`);
  }
});

test("generated deliveries pass the database model", async () => {
  const { balls } = playMatch(7);
  for (const [i, ball] of balls.entries()) {
    await new Ball({ ...ball, matchId: "demo", seq: i + 1 }).validate();
  }
});

test("dismissed batters never bat again", () => {
  for (let seed = 1; seed <= 50; seed++) {
    const out = new Set();
    for (const ball of playMatch(seed).balls) {
      assert.ok(!out.has(ball.batter), `${ball.batter} batted after being out`);
      if (ball.wicket) out.add(ball.wicket.playerOut);
    }
  }
});

test("strike changes on odd runs and at the end of an over", () => {
  assert.equal(applyBall(initialState(), delivery({ runs: 1 }), 20).striker, b);
  assert.equal(applyBall(initialState(), delivery({ runs: 4 }), 20).striker, a);
  assert.equal(applyBall(initialState(), delivery({ extras: { type: "wide", runs: 1 } }), 20).striker, a);
  assert.equal(applyBall(initialState(), delivery({ extras: { type: "legbye", runs: 1 } }), 20).striker, b);
  assert.equal(replay(Array(6).fill(delivery()), 20).striker, b);
});

test("an over needs six legal balls, and the bowler changes with it", () => {
  const wide = delivery({ extras: { type: "wide", runs: 1 } });
  const state = replay([...Array(5).fill(delivery()), wide], 20);
  const sixth = nextDelivery(state, () => 0.5);
  assert.equal(sixth.over, 0);
  assert.equal(sixth.ball, 6);
  applyBall(state, sixth, 20);
  const next = nextDelivery(state, () => 0.5);
  assert.equal(next.over, 1);
  assert.notEqual(next.bowler, sixth.bowler);
});

test("the next batter replaces whoever is out", () => {
  const state = applyBall(initialState(), delivery({ wicket: { kind: "runout", playerOut: b } }), 20);
  assert.deepEqual([state.striker, state.nonStriker], [a, c]);
});

test("innings 2 has a target, ends when it is reached, and then the match is complete", () => {
  const state = replay(Array(6).fill(delivery({ runs: 1 })), 1);
  assert.equal(state.innings, 2);
  assert.equal(state.runs, 0);
  assert.equal(targetOf(state), 7);
  applyBall(state, delivery({ innings: 2, runs: 6 }), 1);
  assert.equal(state.complete, false);
  applyBall(state, delivery({ innings: 2, runs: 1 }), 1);
  assert.equal(state.complete, true);
});