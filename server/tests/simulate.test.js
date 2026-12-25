import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import User from "../src/models/User.js";
import Match from "../src/models/Match.js";
import Ball from "../src/models/Ball.js";
import { signToken } from "../src/middleware/auth.js";
import { isRunning, stopAll } from "../src/services/simulator.js";

process.env.JWT_SECRET = "test-secret";
let server, base;
before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://localhost:${server.address().port}/api/matches`;
});
after(async () => {
  await stopAll();
  server.close();
  server.closeAllConnections();
});

function fake(t, { role = "admin", match = { _id: "demo", oversPerInnings: 20 } } = {}) {
  t.mock.method(User, "findById", async () => ({ _id: "507f1f77bcf86cd799439011", role }));
  t.mock.method(Match, "findById", () => ({ lean: async () => match }));
  t.mock.method(Match, "updateOne", async () => ({}));
  t.mock.method(Ball, "findOne", () => ({ sort: () => ({ lean: async () => null }) }));
}

const post = (body) =>
  fetch(`${base}/demo/simulate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${signToken({ _id: "507f1f77bcf86cd799439011" })}`,
    },
    body: JSON.stringify(body),
  });

test("an admin can start and stop, and the choice is saved", async (t) => {
  fake(t);
  assert.deepEqual(await (await post({})).json(), { running: true });
  assert.equal((await post({ action: "start" })).status, 200);
  assert.deepEqual(await (await post({ action: "stop" })).json(), { running: false });
  const saved = Match.updateOne.mock.calls.map((c) => c.arguments[1].$set.simulating);
  assert.deepEqual(saved, [true, true, false]);
});

test("a fan gets 403 and nothing starts", async (t) => {
  fake(t, { role: "fan" });
  assert.equal((await post({ action: "start" })).status, 403);
  assert.equal(isRunning("demo"), false);
});

test("an unknown match gives 404", async (t) => {
  fake(t, { match: null });
  assert.equal((await post({})).status, 404);
  assert.equal((await fetch(`${base}/demo/simulate`)).status, 404);
});

test("an unknown action gives 400", async (t) => {
  fake(t);
  for (const action of ["pause", "constructor", "resume", ""]) {
    assert.equal((await post({ action })).status, 400, action);
  }
});

test("status is public", async (t) => {
  fake(t);
  const body = await (await fetch(`${base}/demo/simulate`)).json();
  assert.equal(body.running, false);
  assert.equal(body.lastSeq, 0);
  assert.equal(body.score.overs, "0.0");
});