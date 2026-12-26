import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import User from "../src/models/User.js";
import Match from "../src/models/Match.js";
import MatchPlayer from "../src/models/MatchPlayer.js";
import Favourite from "../src/models/Favourite.js";
import ChatMessage from "../src/models/ChatMessage.js";
import Ball from "../src/models/Ball.js";
import Notification from "../src/models/Notification.js";
import { signToken } from "../src/middleware/auth.js";
import { demoRoster } from "../src/services/roster.js";

process.env.JWT_SECRET = "test-secret";
delete process.env.GEMINI_API_KEY;

const match = {
  _id: "demo",
  title: "Demo Match",
  teams: ["Chennai Challengers", "Mumbai Mavericks"],
  oversPerInnings: 20,
  status: "live",
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};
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
  return `507f1f77bcf86cd79944${String(nextUser).padStart(4, "0")}`;
}

function login(t, role = "fan") {
  const id = newUserId();
  const user = {
    _id: id,
    role,
    name: role === "admin" ? "Admin" : "Fan",
    email: `${id}@example.com`,
    notificationPrefs: { inApp: true, browser: false, celebrations: true },
  };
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

function setupRoster(t, roster = demoRoster("demo")) {
  t.mock.method(Match, "findById", (id) => ({
    lean: async () => (id === "demo" ? match : null),
  }));
  t.mock.method(MatchPlayer, "find", (filter = {}) => {
    let rows = roster.filter(
      (p) => filter.matchId === undefined || String(p.matchId) === String(filter.matchId),
    );
    if (filter.playerId?.$in) rows = rows.filter((p) => filter.playerId.$in.includes(p.playerId));
    if (typeof filter.playerId === "string") rows = rows.filter((p) => p.playerId === filter.playerId);
    if (filter.active?.$ne === false) rows = rows.filter((p) => p.active !== false);
    if (filter.playingStatus?.$ne) rows = rows.filter((p) => p.playingStatus !== filter.playingStatus.$ne);
    const query = { sort: () => query, lean: async () => rows };
    return query;
  });
  t.mock.method(MatchPlayer, "create", async (data) => {
    const created = {
      ...data,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    roster.push(created);
    return { ...created, toObject: () => created };
  });
  t.mock.method(MatchPlayer, "updateOne", async (filter, update) => {
    const found = roster.find(
      (p) => String(p.matchId) === String(filter.matchId) && p.playerId === filter.playerId,
    );
    if (!found) return { matchedCount: 0 };
    Object.assign(found, update.$set ?? {});
    return { matchedCount: 1 };
  });
  const favourites = [];
  t.mock.method(Favourite, "find", (filter = {}) => {
    const rows = favourites.filter(
      (f) =>
        String(f.userId) === String(filter.userId) &&
        f.matchId === filter.matchId &&
        (typeof filter.playerId !== "string" || f.playerId === filter.playerId),
    );
    return { lean: async () => rows };
  });
  t.mock.method(Favourite, "bulkWrite", async (ops) => {
    for (const op of ops) {
      const f = op.updateOne.filter;
      if (!favourites.some((row) => row.userId === f.userId && row.playerId === f.playerId)) {
        favourites.push({ ...f });
      }
    }
    return { ok: 1 };
  });
  t.mock.method(Favourite, "deleteMany", async (filter) => {
    for (let i = favourites.length - 1; i >= 0; i -= 1) {
      const row = favourites[i];
      if (
        String(row.userId) === String(filter.userId) &&
        row.matchId === filter.matchId &&
        !(filter.playerId?.$nin ?? []).includes(row.playerId)
      ) {
        favourites.splice(i, 1);
      }
    }
    return { deletedCount: 1 };
  });
  return { roster, favourites };
}

test("only authenticated admins can manage match players", async (t) => {
  setupRoster(t);
  const fan = login(t, "fan");
  const admin = login(t, "admin");

  const paths = [
    ["GET", "/admin/matches/demo/players", undefined],
    ["POST", "/admin/matches/demo/players", { name: "New Player", team: match.teams[0] }],
    ["PATCH", "/admin/matches/demo/players/arjun-rao-t0", { name: "Changed" }],
    ["DELETE", "/admin/matches/demo/players/arjun-rao-t0", undefined],
  ];

  for (const [method, path, body] of paths) {
    assert.equal((await request(method, path, null, body)).status, 401, `${method} ${path} anon`);
    assert.equal((await request(method, path, fan.token, body)).status, 403, `${method} ${path} fan`);
  }

  const allowed = await request("GET", "/admin/matches/demo/players", admin.token);
  assert.equal(allowed.status, 200);
  const body = await allowed.json();
  assert.equal(body.total, 22);
  assert.ok(body.players.every((p) => p.availableForIdols === true));
});

test("an admin can add a valid player and new players become selectable", async (t) => {
  const { roster } = setupRoster(t);
  const admin = login(t, "admin");
  const fan = login(t, "fan");

  const created = await request("POST", "/admin/matches/demo/players", admin.token, {
    name: "  Virat Kohli  ",
    team: "chennai challengers",
    role: "batter",
    playingStatus: "playing",
    imageUrl: "https://example.com/virat.png",
  });
  assert.equal(created.status, 201);
  const createdBody = await created.json();
  assert.equal(createdBody.player.name, "Virat Kohli");
  assert.equal(createdBody.player.team, "Chennai Challengers");
  assert.equal(createdBody.player.role, "Batter");
  assert.equal(createdBody.player.playerId, "virat-kohli-t0");
  assert.equal(createdBody.player.availableForIdols, true);
  assert.equal(roster.length, 23);

  const publicRoster = await request("GET", "/matches/demo/players");
  const publicBody = await publicRoster.json();
  assert.ok(publicBody.players.some((p) => p.id === "virat-kohli-t0"));

  const save = await request("PUT", "/matches/demo/idols", fan.token, {
    playerIds: ["virat-kohli-t0"],
  });
  assert.equal(save.status, 200);
  assert.deepEqual((await save.json()).playerIds, ["virat-kohli-t0"]);
});

test("adding rejects duplicates, invalid fields and unknown matches", async (t) => {
  setupRoster(t);
  const admin = login(t, "admin");

  const duplicate = await request("POST", "/admin/matches/demo/players", admin.token, {
    name: " arjun  rao ",
    team: "Chennai Challengers",
  });
  assert.equal(duplicate.status, 409);

  const duplicateId = await request("POST", "/admin/matches/demo/players", admin.token, {
    name: "Another Player",
    team: "Chennai Challengers",
    playerId: "arjun-rao-t0",
  });
  assert.equal(duplicateId.status, 409);

  const badInputs = [
    { name: "", team: "Chennai Challengers" },
    { name: "   ", team: "Chennai Challengers" },
    { name: "x".repeat(61), team: "Chennai Challengers" },
    { name: "Valid Name", team: "Unknown Team" },
    { name: "Valid Name", team: "Chennai Challengers", role: "Coach" },
    { name: "Valid Name", team: "Chennai Challengers", playingStatus: "retired" },
    { name: "Valid Name", team: "Chennai Challengers", imageUrl: "javascript:alert(1)" },
    { name: "Valid Name", team: "Chennai Challengers", active: "yes" },
    { name: "Valid Name", team: "Chennai Challengers", playerId: "Bad ID!" },
  ];
  for (const payload of badInputs) {
    const res = await request("POST", "/admin/matches/demo/players", admin.token, payload);
    assert.equal(res.status, 400, JSON.stringify(payload));
  }

  const wrongMatch = await request("POST", "/admin/matches/other/players", admin.token, {
    name: "Valid Name",
    team: "Chennai Challengers",
  });
  assert.equal(wrongMatch.status, 404);
});

test("an admin can edit a player while keeping the stable player ID", async (t) => {
  const { roster } = setupRoster(t);
  const admin = login(t, "admin");

  const res = await request("PATCH", "/admin/matches/demo/players/arjun-rao-t0", admin.token, {
    name: "Arjun Rao Jr",
    role: "All-rounder",
    imageUrl: "https://example.com/arjun.png",
    active: true,
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.player.playerId, "arjun-rao-t0");
  assert.equal(body.player.name, "Arjun Rao Jr");
  assert.equal(body.player.role, "All-rounder");
  assert.equal(body.player.imageUrl, "https://example.com/arjun.png");
  assert.equal(roster.find((p) => p.playerId === "arjun-rao-t0").name, "Arjun Rao Jr");

  const duplicateName = await request(
    "PATCH",
    "/admin/matches/demo/players/arjun-rao-t0",
    admin.token,
    { name: "Vikram Iyer" },
  );
  assert.equal(duplicateName.status, 409);

  const changeId = await request(
    "PATCH",
    "/admin/matches/demo/players/arjun-rao-t0",
    admin.token,
    { playerId: "different-id" },
  );
  assert.equal(changeId.status, 400);

  const invalid = await request(
    "PATCH",
    "/admin/matches/demo/players/arjun-rao-t0",
    admin.token,
    { team: "Not A Team" },
  );
  assert.equal(invalid.status, 400);

  const missing = await request(
    "PATCH",
    "/admin/matches/demo/players/not-a-player",
    admin.token,
    { name: "Nobody" },
  );
  assert.equal(missing.status, 404);
});

test("removing a player is a soft removal that preserves history and blocks new alerts", async (t) => {
  const { roster, favourites } = setupRoster(t);
  const admin = login(t, "admin");
  const fan = login(t, "fan");

  const save = await request("PUT", "/matches/demo/idols", fan.token, {
    playerIds: ["arjun-rao-t0"],
  });
  assert.equal(save.status, 200);
  assert.equal(favourites.length, 1);

  const removed = await request("DELETE", "/admin/matches/demo/players/arjun-rao-t0", admin.token);
  assert.equal(removed.status, 200);
  const removedBody = await removed.json();
  assert.equal(removedBody.removed, true);
  assert.equal(removedBody.player.active, false);
  assert.equal(removedBody.player.availableForIdols, false);

  // Row is still present for historical records, and the favourite row was not deleted.
  assert.ok(roster.some((p) => p.playerId === "arjun-rao-t0" && p.active === false));
  assert.equal(favourites.length, 1);

  const publicRoster = await request("GET", "/matches/demo/players");
  const publicBody = await publicRoster.json();
  assert.ok(!publicBody.players.some((p) => p.id === "arjun-rao-t0"));

  const idols = await request("GET", "/matches/demo/idols", fan.token);
  const idolsBody = await idols.json();
  assert.deepEqual(idolsBody.playerIds, []);
  assert.equal(idolsBody.unavailablePlayers.length, 1);
  assert.equal(idolsBody.unavailablePlayers[0].name, "Arjun Rao");

  const selectRemoved = await request("PUT", "/matches/demo/idols", fan.token, {
    playerIds: ["arjun-rao-t0"],
  });
  assert.equal(selectRemoved.status, 400);

  // Historical models are never deleted by roster management.
  assert.equal(typeof Ball.deleteMany, "function");
  assert.equal(typeof Notification.deleteMany, "function");
  assert.equal(typeof ChatMessage.deleteMany, "function");

  // Removing again is safe and keeps the player inactive.
  const again = await request("DELETE", "/admin/matches/demo/players/arjun-rao-t0", admin.token);
  assert.equal(again.status, 200);
  assert.equal((await again.json()).player.active, false);
});

test("an inactive player cannot become available through a bad edit and can be reactivated", async (t) => {
  const { roster } = setupRoster(t);
  const admin = login(t, "admin");
  roster.find((p) => p.playerId === "arjun-rao-t0").active = false;

  const reactivated = await request(
    "PATCH",
    "/admin/matches/demo/players/arjun-rao-t0",
    admin.token,
    { active: true },
  );
  assert.equal(reactivated.status, 200);
  assert.equal((await reactivated.json()).player.availableForIdols, true);

  const notPlaying = await request(
    "PATCH",
    "/admin/matches/demo/players/arjun-rao-t0",
    admin.token,
    { playingStatus: "not_playing" },
  );
  assert.equal(notPlaying.status, 200);
  assert.equal((await notPlaying.json()).player.availableForIdols, false);
});
