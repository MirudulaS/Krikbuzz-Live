import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import Match from "../src/models/Match.js";
import Ball from "../src/models/Ball.js";

let server, base;
before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://localhost:${server.address().port}`;
});
after(() => server.close());

function fakeDb(t, rows = []) {
  const calls = {};
  t.mock.method(Match, "exists", async () => ({ _id: "demo" }));
  t.mock.method(Ball, "find", (filter) => {
    calls.filter = filter;
    return {
      sort: (s) => {
        calls.sort = s;
        return { select: () => ({ lean: async () => rows }) };
      },
    };
  });
  return calls;
}

test("returns balls after since, in seq order", async (t) => {
  const calls = fakeDb(t, [{ seq: 6 }, { seq: 7 }]);
  const res = await fetch(base + "/api/matches/demo/balls?since=5");
  assert.deepEqual(await res.json(), { balls: [{ seq: 6 }, { seq: 7 }] });
  assert.deepEqual(calls.filter, { matchId: "demo", seq: { $gt: 5 } });
  assert.deepEqual(calls.sort, { seq: 1 });
});

test("since defaults to 0", async (t) => {
  const calls = fakeDb(t);
  await fetch(base + "/api/matches/demo/balls");
  assert.equal(calls.filter.seq.$gt, 0);
});

test("rejects a bad since value", async () => {
  for (const q of ["since=-1", "since=abc", "since=1.5", "since=", "since=1&since=2"]) {
    const res = await fetch(`${base}/api/matches/demo/balls?${q}`);
    assert.equal(res.status, 400, q);
  }
});

test("unknown match returns 404", async (t) => {
  t.mock.method(Match, "exists", async () => null);
  const res = await fetch(base + "/api/matches/nope/balls");
  assert.equal(res.status, 404);
});

test("ball model rejects an invalid delivery", async () => {
  await assert.rejects(
    new Ball({
      matchId: "demo",
      seq: 0,
      ball: 7,
    }).validate(),
    (err) => {
      assert.ok(err.errors.seq);
      assert.ok(err.errors.ball);
      assert.ok(err.errors.batter);

      return true;
    }
  );
});

test("a very large since returns an empty list", async (t) => {
  const calls = fakeDb(t, []);
  const res = await fetch(base + "/api/matches/demo/balls?since=999999999999999");
  assert.deepEqual(await res.json(), { balls: [] });
  assert.equal(calls.filter.seq.$gt, 999999999999999);
});

test("a 17-digit since is rejected", async () => {
  const res = await fetch(base + "/api/matches/demo/balls?since=12345678901234567");
  assert.equal(res.status, 400);
});

test("only the requested match is queried and _id is hidden", async (t) => {
  let selected;
  t.mock.method(Match, "exists", async () => ({ _id: "other" }));
  const calls = {};
  t.mock.method(Ball, "find", (filter) => {
    calls.filter = filter;
    return { sort: () => ({ select: (s) => ((selected = s), { lean: async () => [] }) }) };
  });
  await fetch(base + "/api/matches/other/balls");
  assert.equal(calls.filter.matchId, "other");
  assert.equal(selected, "-_id");
});

test("a database failure returns a JSON 500", async (t) => {
  t.mock.method(console, "error", () => {});
  t.mock.method(Match, "exists", async () => { throw new Error("db down"); });
  const res = await fetch(base + "/api/matches/demo/balls");
  assert.equal(res.status, 500);
  assert.ok((await res.json()).error);
});

test("the largest safe integer is accepted, and the next one is rejected", async (t) => {
  fakeDb(t, []);
  assert.equal((await fetch(base + "/api/matches/demo/balls?since=9007199254740991")).status, 200);
  assert.equal((await fetch(base + "/api/matches/demo/balls?since=9007199254740992")).status, 400);
});