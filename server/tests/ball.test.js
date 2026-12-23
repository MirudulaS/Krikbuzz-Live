import { test } from "node:test";
import assert from "node:assert/strict";
import Ball from "../src/models/Ball.js";
import { ballProblems } from "../src/utils/cricket.js";

const base = { matchId: "demo", seq: 1, innings: 1, over: 0, ball: 1, batter: "A", bowler: "B" };
const make = (o) => new Ball({ ...base, ...o });
const paths = async (o) => {
  try {
    await make(o).validate();
    return [];
  } catch (e) {
    return Object.keys(e.errors);
  }
};

test("legal is worked out from the extra type, not from input", async () => {
  const wide = make({ legal: true, ball: 0, extras: { type: "wide", runs: 1 } });
  await wide.validate();
  assert.equal(wide.legal, false);
  const normal = make({ legal: false });
  await normal.validate();
  assert.equal(normal.legal, true);
});

test("valid deliveries pass", async () => {
  assert.deepEqual(await paths({ runs: 4 }), []);
  assert.deepEqual(await paths({ ball: 0, extras: { type: "wide", runs: 1 } }), []);
  assert.deepEqual(await paths({ ball: 3, runs: 6, extras: { type: "noball", runs: 1 } }), []);
  assert.deepEqual(await paths({ wicket: { kind: "bowled", playerOut: "A" } }), []);
  assert.deepEqual(await paths({ ball: 0, extras: { type: "wide", runs: 1 }, wicket: { kind: "stumped", playerOut: "A" } }), []);
});

test("rejects impossible runs and extras", async () => {
  assert.ok((await paths({ runs: 7 })).includes("runs"));
  assert.ok((await paths({ ball: 0, runs: 2, extras: { type: "wide", runs: 1 } })).includes("runs"));
  assert.ok((await paths({ runs: 1, extras: { type: "legbye", runs: 1 } })).includes("runs"));
  assert.ok((await paths({ extras: { type: "wide", runs: 0 }, ball: 0 })).includes("extras.runs"));
  assert.ok((await paths({ extras: { type: "none", runs: 2 } })).includes("extras.runs"));
});

test("rejects impossible wickets", async () => {
  const out = { playerOut: "A" };
  assert.ok((await paths({ ball: 0, extras: { type: "wide", runs: 1 }, wicket: { kind: "bowled", ...out } })).includes("wicket.kind"));
  assert.ok((await paths({ extras: { type: "noball", runs: 1 }, wicket: { kind: "caught", ...out } })).includes("wicket.kind"));
  assert.ok((await paths({ wicket: { kind: "bowled" } })).includes("wicket.playerOut"));
  assert.ok((await paths({ wicket: { playerOut: "A" } })).includes("wicket.kind"));
});

test("ball number must fit the delivery type", async () => {
  assert.ok((await paths({ ball: 0 })).includes("ball"));
  assert.ok((await paths({ ball: 6, extras: { type: "wide", runs: 1 } })).includes("ball"));
});

test("a match can store only one ball per seq", () => {
  const unique = Ball.schema.indexes().find(([keys]) => keys.matchId === 1 && keys.seq === 1);
  assert.ok(unique && unique[1].unique);
});

test("ball number limits, checked on plain objects (as the simulator will)", () => {
  const bad = (o) => ballProblems({ ball: 1, ...o }).some((p) => p.path === "ball");
  assert.ok(bad({ ball: 0 }));
  assert.ok(bad({ ball: 7 }));
  assert.ok(!bad({ ball: 6 }));
  assert.ok(bad({ ball: 6, extras: { type: "wide", runs: 1 } }));
  assert.ok(bad({ ball: -1, extras: { type: "noball", runs: 1 } }));
  assert.ok(!bad({ ball: 0, extras: { type: "noball", runs: 1 } }));
});

test("an unknown extra type is reported, not a crash", async () => {
  const input = { ball: 1, extras: { type: "xyz", runs: 1 }, wicket: { kind: "bowled", playerOut: "A" } };
  assert.doesNotThrow(() => ballProblems(input));
  assert.equal(ballProblems(input)[0].path, "extras.type");
  assert.ok((await paths(input)).includes("extras.type"));
});

test("negative and decimal runs are rejected, even from plain objects", () => {
  const has = (o, path) => ballProblems({ ball: 1, ...o }).some((p) => p.path === path);
  assert.ok(has({ runs: -1 }, "runs"));
  assert.ok(has({ runs: 1.5 }, "runs"));
  assert.ok(has({ runs: "4" }, "runs"));
  assert.ok(has({ extras: { type: "wide", runs: -1 }, ball: 0 }, "extras.runs"));
  assert.ok(has({ extras: { type: "wide", runs: 1.5 }, ball: 0 }, "extras.runs"));
});

test("the model rejects decimal and negative numbers, and long text", async () => {
  assert.ok((await paths({ seq: 1.5 })).includes("seq"));
  assert.ok((await paths({ over: -1 })).includes("over"));
  assert.ok((await paths({ over: 1.2 })).includes("over"));
  assert.ok((await paths({ cycle: 0 })).includes("cycle"));
  assert.ok((await paths({ commentary: "x".repeat(301) })).includes("commentary"));
  assert.ok((await paths({ batter: "x".repeat(61) })).includes("batter"));
});

test("names are trimmed", async () => {
  const b = make({ batter: "  Ravi  " });
  await b.validate();
  assert.equal(b.batter, "Ravi");
});