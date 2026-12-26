import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import User from "../src/models/User.js";
import Match from "../src/models/Match.js";
import Ball from "../src/models/Ball.js";
import MatchPlayer from "../src/models/MatchPlayer.js";
import Favourite from "../src/models/Favourite.js";
import Notification from "../src/models/Notification.js";
import { signToken } from "../src/middleware/auth.js";
import { setHub } from "../src/services/hub.js";
import { processBall } from "../src/services/idols.js";
import { demoRoster } from "../src/services/roster.js";

process.env.JWT_SECRET = "test-secret";
delete process.env.GEMINI_API_KEY;

const demo = { _id: "demo", oversPerInnings: 20, teams: ["Chennai Challengers", "Mumbai Mavericks"] };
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

let nextUser = 0;
function newUserId() {
  nextUser += 1;
  return `507f1f77bcf86cd79943${String(nextUser).padStart(4, "0")}`;
}

function login(t, id = newUserId(), role = "fan") {
  const user = {
    _id: id,
    role,
    name: "Fan",
    email: `${id}@example.com`,
    notificationPrefs: { inApp: true, browser: false, celebrations: true },
  };
  user.lean = async () => user;
  if (!t.userMap) {
    t.userMap = new Map();
    t.mock.method(User, "findById", (lookupId) => {
      const found = t.userMap.get(String(lookupId)) ?? null;
      return Object.assign(Promise.resolve(found), { lean: async () => found });
    });
  }
  t.userMap.set(String(id), user);
  return { user, token: signToken({ _id: id }) };
}

const request = (method, path, token, body) =>
  fetch(base + path, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

function setupIdolRoutes(t) {
  const favourites = [];
  const roster = demoRoster("demo");
  t.mock.method(Match, "findById", () => ({ lean: async () => demo }));
  t.mock.method(MatchPlayer, "find", (filter = {}) => {
    let rows = roster.filter(
      (p) => filter.matchId === undefined || String(p.matchId) === String(filter.matchId),
    );
    if (filter.playerId?.$in) {
      rows = rows.filter((p) => filter.playerId.$in.includes(p.playerId));
    }
    if (typeof filter.playerId === "string") {
      rows = rows.filter((p) => p.playerId === filter.playerId);
    }
    const query = { sort: () => query, lean: async () => rows };
    return query;
  });
  t.mock.method(Favourite, "find", (filter = {}) => {
    let rows = favourites.filter(
      (f) =>
        (filter.userId === undefined || String(f.userId) === String(filter.userId)) &&
        (filter.matchId === undefined || f.matchId === filter.matchId) &&
        (typeof filter.playerId !== "string" || f.playerId === filter.playerId),
    );
    return { lean: async () => rows };
  });
  t.mock.method(Favourite, "bulkWrite", async (ops) => {
    for (const op of ops) {
      const filter = op.updateOne.filter;
      if (
        !favourites.some(
          (f) =>
            String(f.userId) === String(filter.userId) &&
            f.matchId === filter.matchId &&
            f.playerId === filter.playerId,
        )
      ) {
        favourites.push({ ...filter });
      }
    }
    return { ok: 1 };
  });
  t.mock.method(Favourite, "deleteMany", async (filter) => {
    const keep = filter.playerId?.$nin;
    for (let i = favourites.length - 1; i >= 0; i -= 1) {
      const f = favourites[i];
      if (
        String(f.userId) === String(filter.userId) &&
        f.matchId === filter.matchId &&
        (!keep || !keep.includes(f.playerId))
      ) {
        favourites.splice(i, 1);
      }
    }
    return { deletedCount: 1 };
  });
  return { favourites, roster };
}

test("idol endpoints require login", async (t) => {
  setupIdolRoutes(t);
  assert.equal((await request("GET", "/matches/demo/idols")).status, 401);
  assert.equal((await request("PUT", "/matches/demo/idols", null, { playerIds: [] })).status, 401);
});

test("the players endpoint lists the match roster", async (t) => {
  setupIdolRoutes(t);
  const res = await request("GET", "/matches/demo/players");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.matchId, "demo");
  assert.equal(body.players.length, 22);
  assert.ok(body.players.some((p) => p.id === "arjun-rao-t0" && p.name === "Arjun Rao"));
});

test("a fan can save, read, replace and clear idols", async (t) => {
  const { favourites } = setupIdolRoutes(t);
  const me = login(t);

  const save = await request("PUT", "/matches/demo/idols", me.token, {
    playerIds: ["arjun-rao-t0", "vikram-iyer-t0", "rohan-das-t0"],
  });
  assert.equal(save.status, 200);
  assert.deepEqual((await save.json()).playerIds, [
    "arjun-rao-t0",
    "vikram-iyer-t0",
    "rohan-das-t0",
  ]);

  const read = await request("GET", "/matches/demo/idols", me.token);
  assert.equal(read.status, 200);
  assert.deepEqual((await read.json()).playerIds, [
    "arjun-rao-t0",
    "vikram-iyer-t0",
    "rohan-das-t0",
  ]);

  // Replace: remove Arjun and add Karan.
  const replace = await request("PUT", "/matches/demo/idols", me.token, {
    playerIds: ["vikram-iyer-t0", "rohan-das-t0", "karan-mehta-t0"],
  });
  assert.equal(replace.status, 200);
  const afterReplace = await request("GET", "/matches/demo/idols", me.token);
  assert.deepEqual((await afterReplace.json()).playerIds, [
    "vikram-iyer-t0",
    "rohan-das-t0",
    "karan-mehta-t0",
  ]);
  assert.ok(!favourites.some((f) => f.playerId === "arjun-rao-t0"));

  // Clear all.
  const clear = await request("PUT", "/matches/demo/idols", me.token, { playerIds: [] });
  assert.equal(clear.status, 200);
  assert.deepEqual((await clear.json()).playerIds, []);
  assert.equal(favourites.length, 0);
});

test("idol validation enforces max 3, no duplicates and roster membership", async (t) => {
  setupIdolRoutes(t);
  const me = login(t);

  const tooMany = await request("PUT", "/matches/demo/idols", me.token, {
    playerIds: ["arjun-rao-t0", "vikram-iyer-t0", "rohan-das-t0", "karan-mehta-t0"],
  });
  assert.equal(tooMany.status, 400);

  const duplicate = await request("PUT", "/matches/demo/idols", me.token, {
    playerIds: ["arjun-rao-t0", "arjun-rao-t0"],
  });
  assert.equal(duplicate.status, 400);

  const outsider = await request("PUT", "/matches/demo/idols", me.token, {
    playerIds: ["not-a-real-player-t0"],
  });
  assert.equal(outsider.status, 400);

  const badBody = await request("PUT", "/matches/demo/idols", me.token, { playerIds: "arjun-rao-t0" });
  assert.equal(badBody.status, 400);

  const emptyId = await request("PUT", "/matches/demo/idols", me.token, { playerIds: ["  "] });
  assert.equal(emptyId.status, 400);

  const read = await request("GET", "/matches/demo/idols", me.token);
  assert.deepEqual((await read.json()).playerIds, []);
});

test("idol selections are private to each user and do not change another user's picks", async (t) => {
  setupIdolRoutes(t);
  const userA = login(t);
  const userB = login(t);

  await request("PUT", "/matches/demo/idols", userA.token, {
    playerIds: ["arjun-rao-t0"],
  });
  const bBefore = await request("GET", "/matches/demo/idols", userB.token);
  assert.deepEqual((await bBefore.json()).playerIds, []);

  await request("PUT", "/matches/demo/idols", userB.token, {
    playerIds: ["karan-mehta-t0"],
  });
  const aAfter = await request("GET", "/matches/demo/idols", userA.token);
  assert.deepEqual((await aAfter.json()).playerIds, ["arjun-rao-t0"]);
});

// ---------- Event detection and notification persistence ----------

let seqCounter = 0;
function makeBall(overrides = {}) {
  seqCounter += 1;
  return {
    matchId: "demo",
    seq: seqCounter,
    cycle: 1,
    innings: 1,
    over: 0,
    ball: 1,
    legal: true,
    batter: "Arjun Rao",
    bowler: "Ramesh Yadav",
    runs: 0,
    extras: { type: "none", runs: 0 },
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

function mockBallFind(t, allBalls) {
  t.mock.method(Ball, "find", (filter = {}) => {
    let rows = allBalls.filter((ball) => {
      if (filter.matchId !== undefined && ball.matchId !== filter.matchId) return false;
      if (filter.cycle !== undefined && ball.cycle !== filter.cycle) return false;
      if (filter.innings !== undefined && ball.innings !== filter.innings) return false;
      if (filter.batter !== undefined && ball.batter !== filter.batter) return false;
      if (filter.seq?.$lt !== undefined && !(ball.seq < filter.seq.$lt)) return false;
      if (filter.seq?.$lte !== undefined && !(ball.seq <= filter.seq.$lte)) return false;
      return true;
    });
    const query = {
      sort: () => {
        rows = [...rows].sort((a, b) => a.seq - b.seq);
        return query;
      },
      lean: async () => rows,
    };
    return query;
  });
}

function setupDetection(t, { balls = [], favourites = {}, roster = demoRoster("demo") } = {}) {
  seqCounter = balls.length ? Math.max(...balls.map((b) => b.seq)) : 0;
  t.mock.method(MatchPlayer, "find", () => ({ lean: async () => roster }));
  mockBallFind(t, balls);

  const followerMap = { ...favourites };
  t.mock.method(Favourite, "find", (filter = {}) => {
    const key = `${filter.matchId}:${filter.playerId}`;
    const userIds = followerMap[key] ?? [];
    return {
      lean: async () =>
        userIds.map((userId) => ({
          userId,
          matchId: filter.matchId,
          playerId: filter.playerId,
        })),
    };
  });

  const saved = new Map();
  t.mock.method(Notification, "updateOne", async (filter, update) => {
    const key = `${filter.userId}:${filter.notificationId}`;
    if (saved.has(key)) return { matchedCount: 1, upsertedCount: 0 };
    saved.set(key, { _id: `n${saved.size + 1}`, ...update.$setOnInsert });
    return { matchedCount: 0, upsertedCount: 1 };
  });

  const broadcasts = [];
  setHub({
    ball: () => {},
    broadcast: (matchId, data) => broadcasts.push({ matchId, data }),
    watchers: () => 0,
  });
  t.after(() => setHub(null));

  return { saved, broadcasts, followerMap };
}

const ARJUN = "arjun-rao-t0";
const VIKRAM = "vikram-iyer-t0";
const ROHAN = "rohan-das-t0";
const RAMESH = "ramesh-yadav-t1";
const MANOJ = "manoj-pillai-t0";

test("four, six and milestones are detected from saved balls only", async (t) => {
  const favourites = {
    [`demo:${ARJUN}`]: ["u1"],
  };
  const prior = [];
  for (let i = 0; i < 8; i += 1) {
    prior.push(makeBall({ seq: i + 1, ball: i + 1, runs: 6 }));
  }
  // 8 sixes = 48 runs. This ball takes the batter to 52.
  const fiftyBall = makeBall({ seq: 9, ball: 3, runs: 4 });
  const { saved, broadcasts } = setupDetection(t, {
    balls: [...prior, fiftyBall],
    favourites,
  });

  await processBall(fiftyBall, demo);

  const types = broadcasts.map((b) => b.data.eventType);
  assert.deepEqual(types, ["four", "fifty"]);
  assert.ok(saved.has(`u1:demo:9:${ARJUN}:four`));
  assert.ok(saved.has(`u1:demo:9:${ARJUN}:fifty`));
  assert.ok(!saved.has(`u1:demo:9:${ARJUN}:hundred`));
  assert.equal(saved.get(`u1:demo:9:${ARJUN}:four`).playerName, "Arjun Rao");
  assert.equal(saved.get(`u1:demo:9:${ARJUN}:four`).title, "FOUR!");
  assert.equal(saved.get(`u1:demo:9:${ARJUN}:four`).message, "Arjun Rao hit a FOUR!");
  assert.equal(saved.get(`u1:demo:9:${ARJUN}:fifty`).message, "Arjun Rao scored a HALF-CENTURY!");
  assert.equal(broadcasts[0].data.playerName, "Arjun Rao");
  assert.equal(broadcasts[0].data.message, "Arjun Rao hit a FOUR!");
});

test("a hundred is detected on a later ball without repeating milestones", async (t) => {
  const favourites = { [`demo:${ARJUN}`]: ["u1"] };
  const prior = [];
  for (let i = 0; i < 15; i += 1) {
    prior.push(makeBall({ seq: i + 1, ball: i + 1, runs: 6 }));
  }
  prior.push(makeBall({ seq: 16, ball: 4, runs: 4 })); // 94
  const hundredBall = makeBall({ seq: 17, ball: 5, runs: 6 }); // 100
  const { saved, broadcasts } = setupDetection(t, {
    balls: [...prior, hundredBall],
    favourites,
  });

  await processBall(hundredBall, demo);
  const types = broadcasts.map((b) => b.data.eventType);
  assert.deepEqual(types, ["six", "hundred"]);
  assert.ok(saved.has(`u1:demo:17:${ARJUN}:hundred`));
  assert.equal(saved.get(`u1:demo:17:${ARJUN}:hundred`).playerName, "Arjun Rao");
  assert.equal(saved.get(`u1:demo:17:${ARJUN}:hundred`).message, "Arjun Rao scored a CENTURY!");

  // Re-processing the same saved ball creates no duplicates and publishes nothing.
  const before = broadcasts.length;
  await processBall(hundredBall, demo);
  assert.equal(broadcasts.length, before);
});

test("extras are not counted as batter boundaries", async (t) => {
  const favourites = { [`demo:${ARJUN}`]: ["u1"] };
  const byeBall = makeBall({
    seq: 1,
    runs: 0,
    extras: { type: "bye", runs: 4 },
  });
  const { saved, broadcasts } = setupDetection(t, { balls: [byeBall], favourites });

  await processBall(byeBall, demo);
  assert.ok(
    !broadcasts.some((b) => ["four", "six"].includes(b.data.eventType)),
  );
  assert.ok(
    [...saved.values()].every((n) => !["four", "six"].includes(n.eventType)),
  );
});

test("dismissal and bowler wicket are separate, and run-outs are not bowler wickets", async (t) => {
  const favourites = {
    [`demo:${ARJUN}`]: ["u1"],
    [`demo:${ROHAN}`]: ["u2"],
    [`demo:${RAMESH}`]: ["u3"],
  };
  const runOut = makeBall({
    seq: 1,
    wicket: { kind: "runout", playerOut: "Arjun Rao" },
  });
  const bowled = makeBall({
    seq: 2,
    ball: 2,
    batter: "Rohan Das",
    wicket: { kind: "bowled", playerOut: "Rohan Das" },
  });
  const { saved, broadcasts } = setupDetection(t, {
    balls: [runOut, bowled],
    favourites,
  });

  await processBall(runOut, demo);
  const runOutTypes = broadcasts.map((b) => b.data.eventType);
  assert.ok(runOutTypes.includes("dismissed"));
  assert.ok(!runOutTypes.includes("bowler_wicket"));
  assert.equal(saved.get("u1:demo:1:arjun-rao-t0:dismissed").message, "Arjun Rao has been dismissed.");

  broadcasts.length = 0;
  await processBall(bowled, demo);
  const bowledEvents = broadcasts.map((b) => `${b.data.eventType}:${b.data.playerId}`);
  assert.ok(bowledEvents.includes(`dismissed:${ROHAN}`));
  assert.ok(bowledEvents.includes(`bowler_wicket:${RAMESH}`));
  assert.equal(saved.get("u2:demo:2:rohan-das-t0:dismissed").playerName, "Rohan Das");
  assert.equal(saved.get("u3:demo:2:ramesh-yadav-t1:bowler_wicket").playerName, "Ramesh Yadav");
  assert.equal(
    saved.get("u3:demo:2:ramesh-yadav-t1:bowler_wicket").message,
    "Ramesh Yadav took a WICKET!",
  );
});

test("openers enter once, even after a wide first ball, and bowler changes are detected", async (t) => {
  const favourites = {
    [`demo:${ARJUN}`]: ["u1"],
    [`demo:${VIKRAM}`]: ["u2"],
    [`demo:${ROHAN}`]: ["u3"],
    [`demo:${RAMESH}`]: ["u4"],
    [`demo:${MANOJ}`]: ["u5"],
  };
  const wide = makeBall({ seq: 1, ball: 0, legal: false, extras: { type: "wide", runs: 1 } });
  const second = makeBall({ seq: 2, ball: 1, runs: 1 });
  const wicket = makeBall({
    seq: 3,
    ball: 2,
    bowler: "Manoj Pillai",
    wicket: { kind: "caught", playerOut: "Arjun Rao" },
  });
  const { saved, broadcasts } = setupDetection(t, {
    balls: [wide, second, wicket],
    favourites,
  });

  await processBall(wide, demo);
  const openerEvents = broadcasts
    .map((b) => `${b.data.eventType}:${b.data.playerId}`)
    .sort();
  assert.deepEqual(openerEvents, [
    `enters_batting:${ARJUN}`,
    `enters_batting:${VIKRAM}`,
    `starts_bowling:${RAMESH}`,
  ]);
  assert.equal(saved.get(`u1:demo:1:${ARJUN}:enters_batting`).message, "Arjun Rao is coming in to bat!");
  assert.equal(saved.get(`u2:demo:1:${VIKRAM}:enters_batting`).message, "Vikram Iyer is coming in to bat!");
  assert.equal(saved.get(`u4:demo:1:${RAMESH}:starts_bowling`).message, "Ramesh Yadav is coming on to bowl!");

  broadcasts.length = 0;
  await processBall(second, demo);
  assert.deepEqual(broadcasts, []);

  broadcasts.length = 0;
  await processBall(wicket, demo);
  const events = broadcasts.map((b) => `${b.data.eventType}:${b.data.playerId}`);
  assert.ok(events.includes(`dismissed:${ARJUN}`));
  assert.ok(events.includes(`bowler_wicket:${MANOJ}`));
  assert.ok(events.includes(`starts_bowling:${MANOJ}`));
  assert.equal(events.filter((e) => e === `enters_batting:${ROHAN}`).length, 1);
});

test("all followers persist their own notification, and old favourites stop future alerts", async (t) => {
  const favourites = { [`demo:${ARJUN}`]: ["u1", "u2"] };
  const prior = makeBall({ seq: 1, ball: 1, runs: 0 });
  const four = makeBall({ seq: 2, ball: 2, runs: 4 });
  const six = makeBall({ seq: 3, ball: 3, runs: 6 });
  const vikramSix = makeBall({ seq: 4, ball: 4, batter: "Vikram Iyer", runs: 6 });
  const { saved, broadcasts, followerMap } = setupDetection(t, {
    balls: [prior, four, six, vikramSix],
    favourites,
  });

  await processBall(four, demo);
  assert.ok(saved.has(`u1:demo:2:${ARJUN}:four`));
  assert.ok(saved.has(`u2:demo:2:${ARJUN}:four`));
  assert.equal(broadcasts.length, 1);
  assert.equal(broadcasts[0].data.notificationId, `demo:2:${ARJUN}:four`);

  // Re-processing the same ball does not create or publish duplicates.
  await processBall(four, demo);
  assert.equal(saved.size, 2);
  assert.equal(broadcasts.length, 1);

  // Change favourites: Arjun is removed, Vikram is added.
  followerMap[`demo:${ARJUN}`] = [];
  followerMap[`demo:${VIKRAM}`] = ["u2"];

  broadcasts.length = 0;
  await processBall(six, demo);
  assert.deepEqual(broadcasts, []);
  assert.equal(saved.size, 2);

  await processBall(vikramSix, demo);
  assert.ok(saved.has(`u2:demo:4:${VIKRAM}:six`));
  assert.ok(!saved.has(`u1:demo:4:${VIKRAM}:six`));
  assert.equal(saved.get(`u2:demo:4:${VIKRAM}:six`).message, "Vikram Iyer hit a SIX!");
  assert.equal(saved.get(`u2:demo:4:${VIKRAM}:six`).playerName, "Vikram Iyer");
  assert.equal(broadcasts.length, 1);
  assert.equal(broadcasts[0].data.playerId, VIKRAM);
  assert.equal(broadcasts[0].data.playerName, "Vikram Iyer");
});

test("inactive or removed players do not generate future notifications", async (t) => {
  const roster = demoRoster("demo").map((player) =>
    player.playerId === ARJUN ? { ...player, active: false } : player,
  );
  const four = makeBall({ seq: 1, ball: 1, runs: 4 });
  const { saved, broadcasts } = setupDetection(t, {
    balls: [four],
    favourites: { [`demo:${ARJUN}`]: ["u1"] },
    roster,
  });

  await processBall(four, demo);
  assert.equal(saved.size, 0);
  assert.equal(broadcasts.length, 0);
});

// ---------- Notification routes ----------

const NOTIF_ID_1 = "507f1f77bcf86cd799439091";
const NOTIF_ID_2 = "507f1f77bcf86cd799439092";
const MATCH_NOTIF = "507f1f77bcf86cd799439093";
const NOTIF_USER_1 = "507f1f77bcf86cd799439011";
const NOTIF_USER_2 = "507f1f77bcf86cd799439012";

function setupNotificationRoutes(t) {
  const docs = [
    {
      _id: NOTIF_ID_1,
      notificationId: "demo:1:arjun-rao-t0:four",
      userId: NOTIF_USER_1,
      matchId: "demo",
      playerId: ARJUN,
      eventType: "four",
      seq: 1,
      timestamp: new Date("2026-01-01T00:00:00.000Z"),
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      message: "Four!",
      read: false,
    },
    {
      _id: NOTIF_ID_2,
      notificationId: "demo:2:arjun-rao-t0:six",
      userId: NOTIF_USER_2,
      matchId: "demo",
      playerId: ARJUN,
      eventType: "six",
      seq: 2,
      timestamp: new Date("2026-01-01T00:01:00.000Z"),
      createdAt: new Date("2026-01-01T00:01:00.000Z"),
      message: "Six!",
      read: false,
    },
    {
      _id: MATCH_NOTIF,
      notificationId: "other:1:arjun-rao-t0:six",
      userId: NOTIF_USER_1,
      matchId: "other",
      playerId: ARJUN,
      eventType: "six",
      seq: 1,
      timestamp: new Date("2026-01-01T00:02:00.000Z"),
      createdAt: new Date("2026-01-01T00:02:00.000Z"),
      message: "Other match six!",
      read: true,
    },
  ];

  const matches = (doc, filter) => {
    if (String(doc.userId) !== String(filter.userId)) return false;
    if (filter.matchId !== undefined && doc.matchId !== filter.matchId) return false;
    if (filter.read !== undefined && doc.read !== filter.read) return false;
    if (filter.createdAt?.$lt && !(doc.createdAt < filter.createdAt.$lt)) return false;
    return true;
  };

  t.mock.method(Notification, "find", (filter = {}) => {
    const rows = docs.filter((doc) => matches(doc, filter));
    const query = {
      _limit: 50,
      sort: () => query,
      limit: (n) => {
        query._limit = n;
        return query;
      },
      lean: async () => rows.slice(0, query._limit),
    };
    return query;
  });
  t.mock.method(Notification, "countDocuments", async (filter = {}) =>
    docs.filter((doc) => matches(doc, filter)).length,
  );
  t.mock.method(Notification, "updateOne", async (filter = {}, update = {}) => {
    const clauses = filter.$or ?? [];
    const doc = docs.find(
      (item) =>
        String(item.userId) === String(filter.userId) &&
        clauses.some(
          (clause) =>
            (clause.notificationId !== undefined && item.notificationId === clause.notificationId) ||
            (clause._id !== undefined && String(item._id) === String(clause._id)),
        ),
    );
    if (!doc) return { matchedCount: 0 };
    Object.assign(doc, update.$set ?? {});
    return { matchedCount: 1 };
  });

  return docs;
}

test("notification list requires auth and is scoped to the user and match", async (t) => {
  setupNotificationRoutes(t);
  assert.equal((await request("GET", "/notifications")).status, 401);

  const { token: tokenU1 } = login(t, NOTIF_USER_1);
  const listU1 = await request("GET", "/notifications", tokenU1);
  assert.equal(listU1.status, 200);
  const bodyU1 = await listU1.json();
  assert.equal(bodyU1.notifications.length, 2);
  assert.ok(bodyU1.notifications.every((n) => n.notificationId !== "demo:2:arjun-rao-t0:six"));
  assert.equal(bodyU1.unreadCount, 1);

  const scoped = await request("GET", "/notifications?matchId=demo", tokenU1);
  const bodyScoped = await scoped.json();
  assert.equal(bodyScoped.notifications.length, 1);
  assert.equal(bodyScoped.notifications[0].message, "Four!");
  assert.equal(bodyScoped.unreadCount, 1);

  const { token: tokenU2 } = login(t, NOTIF_USER_2);
  const listU2 = await request("GET", "/notifications", tokenU2);
  const bodyU2 = await listU2.json();
  assert.equal(bodyU2.notifications.length, 1);
  assert.equal(bodyU2.notifications[0].message, "Six!");
  assert.equal(bodyU2.unreadCount, 1);
});

test("notifications can be marked read by event id or database id, only by their owner", async (t) => {
  const docs = setupNotificationRoutes(t);
  const { token: tokenU1 } = login(t, NOTIF_USER_1);
  const { token: tokenU2 } = login(t, NOTIF_USER_2);

  // Mark read with the stable event notificationId (what realtime items carry).
  const byEventId = await request(
    "PATCH",
    `/notifications/${encodeURIComponent("demo:1:arjun-rao-t0:four")}/read`,
    tokenU1,
  );
  assert.equal(byEventId.status, 200);
  assert.equal(docs[0].read, true);

  // Another user cannot mark u1's notification read.
  const crossUser = await request(
    "PATCH",
    `/notifications/${encodeURIComponent("demo:1:arjun-rao-t0:four")}/read`,
    tokenU2,
  );
  assert.equal(crossUser.status, 404);
  assert.equal(docs[0].read, true);

  // Database id also works for the owner.
  const byDbId = await request("PATCH", `/notifications/${MATCH_NOTIF}/read`, tokenU1);
  assert.equal(byDbId.status, 200);

  const missing = await request("PATCH", "/notifications/does-not-exist/read", tokenU1);
  assert.equal(missing.status, 404);

  const invalid = await request("PATCH", `/notifications/${"x".repeat(201)}/read`, tokenU1);
  assert.equal(invalid.status, 400);
});

test("notification preferences can be read and updated by the logged-in user", async (t) => {
  const me = login(t);
  t.mock.method(User, "updateOne", async (filter, update) => {
    for (const [key, value] of Object.entries(update.$set ?? {})) {
      if (key.startsWith("notificationPrefs.")) {
        me.user.notificationPrefs[key.split(".")[1]] = value;
      }
    }
    return { matchedCount: 1 };
  });

  assert.equal((await request("GET", "/notifications/preferences")).status, 401);

  const initial = await request("GET", "/notifications/preferences", me.token);
  assert.equal(initial.status, 200);
  assert.deepEqual((await initial.json()).preferences, {
    inApp: true,
    browser: false,
    celebrations: true,
  });

  const update = await request("PATCH", "/notifications/preferences", me.token, {
    celebrations: false,
    browser: true,
  });
  assert.equal(update.status, 200);
  assert.deepEqual((await update.json()).preferences, {
    inApp: true,
    browser: true,
    celebrations: false,
  });

  const invalid = await request("PATCH", "/notifications/preferences", me.token, { inApp: "yes" });
  assert.equal(invalid.status, 400);
});

// ---------- Individual idol performance route ----------

test("performance API requires login, scopes players and validates active roster membership", async (t) => {
  setupIdolRoutes(t);
  const me = login(t);
  t.mock.method(Ball, "findOne", () => ({
    sort: () => ({ lean: async () => null }),
  }));

  assert.equal((await request("GET", "/matches/demo/idols/performance")).status, 401);

  const selected = await request(
    "GET",
    `/matches/demo/idols/performance?playerIds=${ARJUN},${MANOJ}`,
    me.token,
  );
  assert.equal(selected.status, 200);
  const body = await selected.json();
  assert.equal(body.matchId, "demo");
  assert.deepEqual(body.players.map((p) => p.player.id), [ARJUN, MANOJ]);
  assert.equal(body.players[0].player.name, "Arjun Rao");
  assert.equal(body.players[0].batting.runs, 0);
  assert.equal(body.players[0].status, "Awaiting start");
  assert.deepEqual(body.players[0].recentEvents, []);

  const outsider = await request(
    "GET",
    "/matches/demo/idols/performance?playerIds=not-a-player-t0",
    me.token,
  );
  assert.equal(outsider.status, 400);

  const tooMany = await request(
    "GET",
    `/matches/demo/idols/performance?playerIds=${ARJUN},${MANOJ},${VIKRAM},${ROHAN}`,
    me.token,
  );
  assert.equal(tooMany.status, 400);

  // Without playerIds it uses the user's saved favourites only.
  await request("PUT", "/matches/demo/idols", me.token, { playerIds: [ARJUN] });
  const saved = await request("GET", "/matches/demo/idols/performance", me.token);
  assert.equal(saved.status, 200);
  assert.deepEqual((await saved.json()).players.map((p) => p.player.id), [ARJUN]);
});
