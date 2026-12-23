import { test } from "node:test";
import assert from "node:assert/strict";
import { computeScorecard, computeInningsScorecards } from "../src/utils/scorecard.js";

const ball = (o = {}) => ({ runs: 0, extras: { type: "none", runs: 0 }, ...o });

test("an empty innings is all zeros", () => {
  assert.deepEqual(computeScorecard([]), { runs: 0, batRuns: 0, extraRuns: 0, wickets: 0, legalBalls: 0, overs: "0.0", runRate: 0 });
});

test("wides and no-balls add runs but are not legal balls", () => {
  const card = computeScorecard([
    ball({ runs: 4 }),
    ball({ extras: { type: "wide", runs: 1 } }),
    ball({ runs: 2, extras: { type: "noball", runs: 1 } }),
    ball({ runs: 1 }),
  ]);
  assert.equal(card.runs, 9);
  assert.equal(card.legalBalls, 2);
  assert.equal(card.overs, "0.2");
  assert.equal(card.runRate, 27);
});

test("byes and leg byes are legal balls", () => {
  const card = computeScorecard([ball({ extras: { type: "bye", runs: 2 } }), ball({ extras: { type: "legbye", runs: 1 } })]);
  assert.equal(card.runs, 3);
  assert.equal(card.legalBalls, 2);
});

test("six legal balls make one over, and wickets are counted", () => {
  const balls = Array.from({ length: 7 }, (_, i) => ball(i === 2 ? { wicket: { kind: "bowled", playerOut: "A" } } : {}));
  const card = computeScorecard(balls);
  assert.equal(card.overs, "1.1");
  assert.equal(card.wickets, 1);
});

test("run rate is rounded to 2 decimals", () => {
  assert.equal(computeScorecard([ball({ runs: 1 }), ball(), ball()]).runRate, 2);
  assert.equal(computeScorecard([ball({ runs: 1 }), ball(), ball(), ball(), ball(), ball(), ball()]).runRate, 0.86);
});

test("missing input is handled", () => {
  assert.equal(computeScorecard().runs, 0);
  assert.equal(computeScorecard(null).legalBalls, 0);
  assert.deepEqual(computeInningsScorecards(), {});
});

test("bat runs and extras are counted separately", () => {
  const card = computeScorecard([ball({ runs: 4 }), ball({ extras: { type: "wide", runs: 2 } })]);
  assert.equal(card.batRuns, 4);
  assert.equal(card.extraRuns, 2);
  assert.equal(card.runs, 6);
});

test("each innings is calculated separately", () => {
  const cards = computeInningsScorecards([
    ball({ innings: 1, runs: 6 }),
    ball({ innings: 1, runs: 1 }),
    ball({ innings: 2, runs: 2, wicket: { kind: "lbw", playerOut: "A" } }),
  ]);
  assert.equal(cards[1].runs, 7);
  assert.equal(cards[1].legalBalls, 2);
  assert.equal(cards[2].runs, 2);
  assert.equal(cards[2].wickets, 1);
});

test("a full over with a wide and a no-ball takes 8 deliveries", () => {
  const over = [
    ball(), ball({ extras: { type: "wide", runs: 1 } }), ball(), ball({ extras: { type: "noball", runs: 1 } }),
    ball(), ball(), ball(), ball(),
  ];
  const card = computeScorecard(over);
  assert.equal(card.legalBalls, 6);
  assert.equal(card.overs, "1.0");
  assert.equal(card.runs, 2);
});