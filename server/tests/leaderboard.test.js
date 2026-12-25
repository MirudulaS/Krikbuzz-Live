import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import User from "../src/models/User.js";
import Match from "../src/models/Match.js";
import Ball from "../src/models/Ball.js";
import Prediction from "../src/models/Prediction.js";
import { signToken } from "../src/middleware/auth.js";
import { onBall } from "../src/services/live.js";
import { setHub } from "../src/services/hub.js";

process.env.JWT_SECRET = "test-secret";
delete process.env.GEMINI_API_KEY;

const U1 = "507f1f77bcf86cd799439011";
const U2 = "507f1f77bcf86cd799439012";
const U3 = "507f1f77bcf86cd799439013";
const U4 = "507f1f77bcf86cd799439014";
const U5 = "507f1f77bcf86cd799439015";
const U9 = "507f1f77bcf86cd799439019";

const demo = { _id: "demo", oversPerInnings: 20, teams: ["Reds", "Blues"] };
let server, base;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://localhost:${server.address().port}/api`;
});
after(() => {
  server.close();
  server.closeAllConnections();
});

const get = (path, token) =>
  fetch(base + path, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

const group = (userId, points, count = 1) => ({ _id: { userId, points }, count });

function login(t, overrides = {}) {
  const _id = overrides._id ?? U2;
  const user = { _id, role: "fan", name: "Fan", ...overrides };
  t.mock.method(User, "findById", async () => user);
  return { _id, token: signToken({ _id }) };
}

function mockLeaders(t, groups, names = {}) {
  const aggregate = t.mock.method(Prediction, "aggregate", async () => groups);
  const find = t.mock.method(User, "find", (filter) => ({
    select: (fields) => ({
      lean: async () => {
        const ids = filter?._id?.$in;
        return Object.entries(names)
          .filter(([id]) => !ids || ids.map(String).includes(String(id)))
          .map(([_id, name]) => ({ _id, name, email: "hidden@example.com", passwordHash: "secret" }));
      },
    }),
  }));
  return { aggregate, find };
}

test("overall leaderboard orders by points, then exact picks, shares ranks and shows accuracy", async (t) => {
  mockLeaders(
    t,
    [
      group(U1, 10, 2),
      group(U2, 10, 1),
      group(U2, 3, 2),
      group(U3, 10, 2),
      group(U3, 3, 1),
      group(U4, 10, 1),
      group(U4, 3, 2),
    ],
    { [U1]: "Asha", [U2]: "Bilal", [U3]: "Chitra", [U4]: "Dev" }
  );

  const res = await get("/leaderboard");
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {
    leaderboard: [
      { rank: 1, userId: U3, name: "Chitra", points: 23, correct: 2, total: 3, accuracy: 67 },
      { rank: 2, userId: U1, name: "Asha", points: 20, correct: 2, total: 2, accuracy: 100 },
      { rank: 3, userId: U2, name: "Bilal", points: 16, correct: 1, total: 3, accuracy: 33 },
      { rank: 3, userId: U4, name: "Dev", points: 16, correct: 1, total: 3, accuracy: 33 },
    ],
  });
});

test("equal points are ordered by exact picks before the user id tie-break", async (t) => {
  mockLeaders(
    t,
    [group(U1, 3, 10), group(U2, 10, 3)],
    { [U1]: "Near Picks", [U2]: "Exact Picks" }
  );

  const body = await (await get("/leaderboard")).json();
  assert.deepEqual(
    body.leaderboard.map((row) => [row.userId, row.points, row.correct, row.rank]),
    [[U2, 30, 3, 1], [U1, 30, 0, 2]]
  );
});

test("match leaderboard only counts that match, and invalid or unknown ids are handled", async (t) => {
  let found = demo;
  t.mock.method(Match, "findById", () => ({ lean: async () => found }));
  const { aggregate } = mockLeaders(t, [group(U1, 10)], { [U1]: "Asha" });
  const me = login(t, { _id: U1, name: "Asha" });

  const res = await get("/matches/demo/leaderboard?page=1&limit=10");
  assert.equal(res.status, 200);
  assert.equal(aggregate.mock.calls[0].arguments[0][0].$match.matchId, "demo");
  assert.deepEqual(await res.json(), {
    leaderboard: [{ rank: 1, userId: U1, name: "Asha", points: 10, correct: 1, total: 1, accuracy: 100 }],
    pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
  });

  found = null;
  assert.equal((await get("/matches/nope/leaderboard")).status, 404);
  assert.equal((await get("/matches/nope/leaderboard/me", me.token)).status, 404);
  assert.equal((await get("/leaderboard?matchId=Bad_ID")).status, 400);
  assert.equal((await get("/leaderboard?matchId=")).status, 400);
});

test("empty leaderboards return empty lists and zero totals", async (t) => {
  mockLeaders(t, []);

  const plain = await get("/leaderboard");
  assert.equal(plain.status, 200);
  assert.deepEqual(await plain.json(), { leaderboard: [] });

  const paged = await get("/leaderboard?page=2&limit=5");
  assert.deepEqual(await paged.json(), {
    leaderboard: [],
    pagination: { page: 2, limit: 5, total: 0, totalPages: 0 },
  });
});

test("pagination returns the right slice and page metadata", async (t) => {
  const groups = [group(U1, 10, 1), group(U2, 10, 2), group(U3, 10, 3), group(U4, 10, 4), group(U5, 10, 5)];
  const names = { [U1]: "One", [U2]: "Two", [U3]: "Three", [U4]: "Four", [U5]: "Five" };
  const { find } = mockLeaders(t, groups, names);

  const first = await get("/leaderboard?page=1&limit=2");
  assert.deepEqual(await first.json(), {
    leaderboard: [
      { rank: 1, userId: U5, name: "Five", points: 50, correct: 5, total: 5, accuracy: 100 },
      { rank: 2, userId: U4, name: "Four", points: 40, correct: 4, total: 4, accuracy: 100 },
    ],
    pagination: { page: 1, limit: 2, total: 5, totalPages: 3 },
  });
  assert.deepEqual(find.mock.calls[0].arguments[0]._id.$in, [U5, U4]);

  const second = await get("/leaderboard?page=2&limit=2");
  assert.deepEqual((await second.json()).leaderboard.map((row) => row.userId), [U3, U2]);

  const third = await get("/leaderboard?page=3&limit=2");
  assert.deepEqual((await third.json()).leaderboard.map((row) => row.userId), [U1]);
});

test("pagination keeps shared ranks across page boundaries", async (t) => {
  mockLeaders(
    t,
    [group(U1, 10, 2), group(U2, 10, 1), group(U3, 10, 1)],
    { [U1]: "A", [U2]: "B", [U3]: "C" }
  );

  const pages = [];
  for (let page = 1; page <= 3; page += 1) {
    const body = await (await get(`/leaderboard?page=${page}&limit=1`)).json();
    pages.push(body.leaderboard[0]);
  }

  assert.deepEqual(pages.map((row) => [row.userId, row.rank]), [[U1, 1], [U2, 2], [U3, 2]]);
  assert.equal(pages[1].rank, pages[2].rank);
});

test("invalid pagination is rejected and the maximum page size is enforced", async (t) => {
  const { aggregate } = mockLeaders(t, []);
  t.mock.method(Match, "findById", () => ({ lean: async () => demo }));

  const badQueries = [
    "page=0",
    "page=-1",
    "page=abc",
    "page=1.5",
    "page=1&page=2",
    "limit=0",
    "limit=-5",
    "limit=abc",
    "limit=1.5",
    "limit=51",
    "limit=1&limit=2",
  ];
  for (const query of badQueries) {
    const res = await get(`/leaderboard?${query}`);
    assert.equal(res.status, 400, query);
    assert.match((await res.json()).error, /pagination/i);
  }
  assert.equal(aggregate.mock.callCount(), 0);

  assert.equal((await get("/leaderboard?limit=50")).status, 200);
  assert.equal((await get("/leaderboard?page=100000&limit=50")).status, 200);
  assert.equal((await get("/leaderboard?page=100001&limit=50")).status, 400);
  assert.equal((await get("/matches/demo/leaderboard?limit=51")).status, 400);
});

test("current-user position needs a login and uses only the token user", async (t) => {
  const { find } = mockLeaders(
    t,
    [group(U1, 10, 2), group(U2, 10, 1)],
    { [U1]: "Asha", [U2]: "Bilal" }
  );
  const me = login(t, { _id: U2, name: "Bilal", email: "bilal@example.com", passwordHash: "secret" });

  assert.equal((await get("/leaderboard/me")).status, 401);
  assert.equal((await get("/matches/demo/leaderboard/me")).status, 401);

  const res = await get(`/leaderboard/me?userId=${U1}`, me.token);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body, {
    entry: { rank: 2, userId: U2, name: "Bilal", points: 10, correct: 1, total: 1, accuracy: 100 },
  });
  assert.deepEqual(Object.keys(body.entry).sort(), [
    "accuracy",
    "correct",
    "name",
    "points",
    "rank",
    "total",
    "userId",
  ]);
  assert.equal(find.mock.callCount(), 0);

  const nobody = login(t, { _id: U9, name: "New Fan" });
  assert.deepEqual(await (await get("/leaderboard/me", nobody.token)).json(), { entry: null });
});

test("match current-user position needs a login, checks the match and uses the token user", async (t) => {
  t.mock.method(Match, "findById", () => ({ lean: async () => demo }));
  mockLeaders(t, [group(U1, 10, 1), group(U2, 3, 1)], { [U1]: "Asha", [U2]: "Bilal" });
  const me = login(t, { _id: U2, name: "Bilal" });

  assert.equal((await get("/matches/demo/leaderboard/me")).status, 401);

  const res = await get(`/matches/demo/leaderboard/me?userId=${U1}`, me.token);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {
    entry: { rank: 2, userId: U2, name: "Bilal", points: 3, correct: 0, total: 1, accuracy: 0 },
  });
});

test("a settled over publishes the leaderboard event once", async (t) => {
  const overBalls = Array.from({ length: 6 }, (_, i) => ({
    seq: i + 1,
    cycle: 1,
    innings: 1,
    over: 0,
    ball: i + 1,
    legal: true,
    runs: 1,
    extras: { type: "none", runs: 0 },
    createdAt: new Date(1000),
  }));
  const pending = [
    {
      _id: "p1",
      userId: U1,
      matchId: "demo",
      cycle: 1,
      innings: 1,
      over: 0,
      bucket: "6-10",
      status: "pending",
      createdAt: new Date(500),
    },
  ];

  t.mock.method(Prediction, "find", () => ({ lean: async () => pending }));
  const update = t.mock.method(Prediction, "updateOne", async () => ({ modifiedCount: 1 }));
  t.mock.method(Ball, "findOne", () => ({ sort: () => ({ lean: async () => overBalls.at(-1) }) }));
  t.mock.method(Ball, "find", () => ({ sort: () => ({ lean: async () => overBalls }) }));

  const broadcasts = [];
  setHub({
    ball: () => {},
    broadcast: (matchId, data) => broadcasts.push({ matchId, data }),
    watchers: () => 0,
  });
  t.after(() => setHub(null));

  await onBall({ matchId: "demo", seq: 6 }, null);

  assert.deepEqual(update.mock.calls[0].arguments[1].$set, { status: "scored", points: 10, actualRuns: 6 });
  assert.deepEqual(broadcasts, [{ matchId: "demo", data: { type: "leaderboard", matchId: "demo" } }]);
});

test("no leaderboard event is sent when nothing settles", async (t) => {
  t.mock.method(Prediction, "find", () => ({ lean: async () => [] }));

  const broadcasts = [];
  setHub({
    ball: () => {},
    broadcast: (matchId, data) => broadcasts.push({ matchId, data }),
    watchers: () => 0,
  });
  t.after(() => setHub(null));

  await onBall({ matchId: "demo", seq: 1 }, null);
  assert.deepEqual(broadcasts, []);
});
