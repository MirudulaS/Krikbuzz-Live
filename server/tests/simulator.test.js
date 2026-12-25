import { test } from "node:test";
import assert from "node:assert/strict";
import Match from "../src/models/Match.js";
import Ball from "../src/models/Ball.js";
import * as simulator from "../src/services/simulator.js";

const flush = () => new Promise((resolve) => setImmediate(resolve));

// An in-memory stand-in for the two collections
function fakeDb(t, { rows = [], overs = 20, match = {} } = {}) {
  const demo = {
    _id: "demo",
    teams: ["Chennai Challengers", "Mumbai Mavericks"],
    oversPerInnings: overs,
    ...match,
  };
  const matches = (filter) => rows.filter((r) => filter.cycle === undefined || r.cycle === filter.cycle);
  t.mock.method(Match, "findById", () => ({ lean: async () => demo }));
  t.mock.method(Ball, "findOne", () => ({ sort: () => ({ lean: async () => rows.at(-1) ?? null }) }));
  t.mock.method(Ball, "find", (filter) => ({ sort: () => ({ lean: async () => matches(filter) }) }));
  t.mock.method(Ball, "create", async (doc) => {
    const ball = new Ball(doc);
    await ball.validate();
    rows.push(ball.toObject());
    return ball;
  });
  t.mock.method(Ball, "deleteMany", async () => ({}));
  return rows;
}


test("balls are saved with an increasing seq, then published", async (t) => {
  const rows = fakeDb(t);
  const published = [];
  const metadata = [];

  const listener = (ball, summary) => {
    published.push([ball.seq, rows.length]);
    metadata.push(summary);
  };

  simulator.events.on("ball", listener);
  t.after(() => simulator.events.off("ball", listener));

  for (let i = 0; i < 3; i++) {
    await simulator.playBall("demo");
  }

  assert.deepEqual(published, [[1, 1], [2, 2], [3, 3]]);

  for (const summary of metadata) {
    assert.equal(summary.cycle, 1);
    assert.equal(summary.innings, 1);
    assert.equal(summary.complete, false);
    assert.equal(summary.batting, "Chennai Challengers");
    assert.equal(summary.bowling, "Mumbai Mavericks");
    assert.equal(typeof summary.striker, "string");
    assert.equal(typeof summary.nonStriker, "string");
    assert.ok(summary.striker.length > 0);
    assert.ok(summary.nonStriker.length > 0);
    assert.equal(summary.target, null);
    assert.ok(summary.score);
  }
});


test("after a restart it continues from the last saved ball", async (t) => {
  const rows = fakeDb(t);
  for (let i = 0; i < 20; i++) await simulator.playBall("demo");
  const last = rows.at(-1);
  const next = await simulator.playBall("demo"); // nothing is held in memory between balls
  assert.equal(next.seq, last.seq + 1);
  assert.equal(next.cycle, last.cycle);
  assert.ok(next.over >= last.over);
});

test("a finished match starts a new cycle without resetting seq", async (t) => {
  const rows = fakeDb(t, { overs: 1 });
  while (rows.at(-1)?.cycle !== 2) await simulator.playBall("demo");
  const first = rows.at(-1);
  assert.equal(first.seq, rows.length);
  assert.deepEqual([first.innings, first.over], [1, 0]);
});

test("a failed save publishes nothing", async (t) => {
  fakeDb(t);
  t.mock.method(Ball, "create", async () => { throw new Error("db down"); });
  let published = 0;
  const listener = () => published++;
  simulator.events.on("ball", listener);
  t.after(() => simulator.events.off("ball", listener));
  await assert.rejects(simulator.playBall("demo"), /db down/);
  assert.equal(published, 0);
});

test("one loop per match, one ball every 2.5 seconds, and stop ends it", async (t) => {
  const rows = fakeDb(t);
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  assert.equal(simulator.startLoop("demo"), true);
  assert.equal(simulator.startLoop("demo"), false);
  const tick = async (ms) => {
    t.mock.timers.tick(ms);
    for (let i = 0; i < 5; i++) await flush();
  };
  await tick(2499);
  assert.equal(rows.length, 0);
  await tick(1);
  assert.equal(rows.length, 1);
  await tick(2500);
  assert.equal(rows.length, 2);
  await simulator.stopLoop("demo");
  await tick(10000);
  assert.equal(rows.length, 2);
  assert.equal(simulator.isRunning("demo"), false);
});

test("the loop carries on after a database error", async (t) => {
  const rows = fakeDb(t);
  const create = Ball.create;
  let fail = true;
  t.mock.method(Ball, "create", async (doc) => {
    if (fail) { fail = false; throw new Error("db down"); }
    return create(doc);
  });
  t.mock.method(console, "error", () => {});
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  simulator.startLoop("demo");
  for (let n = 0; n < 2; n++) {
    t.mock.timers.tick(2500);
    for (let i = 0; i < 5; i++) await flush();
  }
  assert.equal(rows.length, 1);
  assert.equal(rows[0].seq, 1);
  await simulator.stopAll();
});