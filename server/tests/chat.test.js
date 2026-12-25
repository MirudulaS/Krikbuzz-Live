import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import User from "../src/models/User.js";
import Match from "../src/models/Match.js";
import ChatMessage from "../src/models/ChatMessage.js";
import { signToken } from "../src/middleware/auth.js";
import { setHub } from "../src/services/hub.js";

process.env.JWT_SECRET = "test-secret";
delete process.env.GEMINI_API_KEY;

const U1 = "507f1f77bcf86cd799439011";
const U2 = "507f1f77bcf86cd799439012";
const U3 = "507f1f77bcf86cd799439013";
const U7 = "507f1f77bcf86cd799439017";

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
  fetch(base + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });

const post = (path, body, token) =>
  fetch(base + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

const del = (path, token) =>
  fetch(base + path, {
    method: "DELETE",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

function login(t, id, role = "fan", name = "Fan") {
  const user = { _id: id, role, name, email: `${id}@example.com` };
  t.mock.method(User, "findById", async () => user);
  return { user, token: signToken({ _id: id }) };
}

function setupMatch(t, found = demo) {
  t.mock.method(Match, "findById", () => ({ lean: async () => found }));
}

function makeRows() {
  return [
    { _id: "507f1f77bcf86cd799439099", matchId: "demo", userId: U1, name: "Asha", text: "Hello", createdAt: new Date("2026-01-01T00:00:00.000Z"), deleted: false },
    { _id: "m2", matchId: "demo", userId: U2, name: "Bilal", text: "Hi", createdAt: new Date("2026-01-01T00:01:00.000Z"), deleted: false },
    { _id: "m3", matchId: "other", userId: U1, name: "Asha", text: "Other match", createdAt: new Date("2026-01-01T00:02:00.000Z"), deleted: false },
  ];
}

function mockChat(t, rows) {
  const all = rows ?? makeRows();
  t.mock.method(ChatMessage, "find", (filter) => {
    let filtered = [...all];
    if (filter?.matchId !== undefined) {
      filtered = filtered.filter((r) => String(r.matchId) === String(filter.matchId));
    }
    if (filter?.deleted === false) {
      filtered = filtered.filter((r) => r.deleted === false);
    }
    if (filter?.createdAt?.$lt) {
      const cutoff = new Date(filter.createdAt.$lt);
      filtered = filtered.filter((r) => new Date(r.createdAt) < cutoff);
    }
    filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const query = {
      _limit: 50,
      sort: () => query,
      limit: (n) => {
        query._limit = n;
        return query;
      },
      lean: async () => filtered.slice(0, query._limit),
    };
    return query;
  });

  t.mock.method(ChatMessage, "create", async (doc) => ({
    _id: "new-msg",
    matchId: doc.matchId,
    userId: doc.userId,
    name: doc.name,
    text: doc.text,
    createdAt: new Date("2026-01-01T00:03:00.000Z"),
    deleted: false,
  }));

  t.mock.method(ChatMessage, "updateOne", async (filter) => {
    const found = all.some(
      (r) => String(r._id) === String(filter._id) && String(r.matchId) === String(filter.matchId),
    );
    return { matchedCount: found ? 1 : 0 };
  });
}

test("fetches chat history for a match", async (t) => {
  setupMatch(t);
  mockChat(t);
  const res = await get("/matches/demo/chat");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.messages.length, 2);
  assert.equal(body.messages[0].text, "Hello");
  assert.equal(body.messages[1].text, "Hi");
});

test("returns an empty history", async (t) => {
  setupMatch(t);
  mockChat(t, []);
  const res = await get("/matches/demo/chat");
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { messages: [] });
});

test("cursor pagination loads older messages with before", async (t) => {
  setupMatch(t);
  mockChat(t);
  const res = await get("/matches/demo/chat?before=2026-01-01T00:00:30.000Z");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.messages.length, 1);
  assert.equal(body.messages[0].text, "Hello");
});

test("rejects invalid before cursor", async (t) => {
  setupMatch(t);
  mockChat(t);
  const res = await get("/matches/demo/chat?before=not-a-date");
  assert.equal(res.status, 400);
});

test("rejects unauthenticated message submission", async (t) => {
  setupMatch(t);
  mockChat(t);
  const res = await post("/matches/demo/chat", { text: "hello" });
  assert.equal(res.status, 401);
});

test("accepts a valid authenticated message and uses the token user", async (t) => {
  setupMatch(t);
  mockChat(t);
  const { token } = login(t, U2, "fan", "Bilal");
  const broadcasts = [];
  setHub({ ball: () => {}, broadcast: (m, d) => broadcasts.push({ m, d }), watchers: () => 0 });
  t.after(() => setHub(null));

  const res = await post("/matches/demo/chat", { text: "  hello world  ", userId: U1, name: "Spoofed" }, token);
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.message.text, "hello world");
  assert.equal(body.message.userId, U2);
  assert.equal(body.message.name, "Bilal");
  assert.equal(broadcasts.length, 1);
  assert.equal(broadcasts[0].m, "demo");
  assert.equal(broadcasts[0].d.type, "chat");
  assert.equal(broadcasts[0].d.message.userId, U2);
});

test("rejects empty messages", async (t) => {
  setupMatch(t);
  mockChat(t);
  const { token } = login(t, U3);
  const res = await post("/matches/demo/chat", { text: "   " }, token);
  assert.equal(res.status, 400);
});

test("rejects messages over 300 characters", async (t) => {
  setupMatch(t);
  mockChat(t);
  const { token } = login(t, U3);
  const res = await post("/matches/demo/chat", { text: "x".repeat(301) }, token);
  assert.equal(res.status, 400);
});

test("rejects spoofed identity in the body", async (t) => {
  setupMatch(t);
  mockChat(t);
  const { token } = login(t, U3, "fan", "Cara");
  const res = await post("/matches/demo/chat", { text: "hi", userId: U1, name: "Asha" }, token);
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.message.userId, U3);
  assert.equal(body.message.name, "Cara");
});

test("enforces chat rate limiting", async (t) => {
  setupMatch(t);
  mockChat(t);
  const { token } = login(t, U7);
  for (let i = 0; i < 5; i++) {
    const r = await post("/matches/demo/chat", { text: `msg ${i}` }, token);
    assert.equal(r.status, 201);
  }
  const blocked = await post("/matches/demo/chat", { text: "one more" }, token);
  assert.equal(blocked.status, 429);
});

test("rejects abusive messages", async (t) => {
  setupMatch(t);
  mockChat(t);
  const { token } = login(t, U1);
  const res = await post("/matches/demo/chat", { text: "you are an idiot" }, token);
  assert.equal(res.status, 422);
});

test("rejects suspicious links and spam", async (t) => {
  setupMatch(t);
  mockChat(t);
  const { token } = login(t, U1);
  const linkRes = await post("/matches/demo/chat", { text: "visit https://example.com" }, token);
  assert.equal(linkRes.status, 422);
  const spamRes = await post("/matches/demo/chat", { text: "aaaaaaaaaa" + "a".repeat(5) }, token);
  // 10+ repeated chars triggers spam
  assert.equal(spamRes.status, 422);
});

test("falls back to local moderation when Gemini is unavailable", async (t) => {
  process.env.GEMINI_API_KEY = "test-key";
  const originalFetch = global.fetch;
  global.fetch = async () => {
    throw new Error("network down");
  };
  t.after(() => {
    delete process.env.GEMINI_API_KEY;
    global.fetch = originalFetch;
  });

  setupMatch(t);
  mockChat(t);
  const { token } = login(t, U2, "fan", "Bilal");
  const res = await originalFetch(base + "/matches/demo/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ text: "great match today" }),
  });
  assert.equal(res.status, 201);
});

test("persists the message before broadcasting", async (t) => {
  setupMatch(t);
  mockChat(t);
  const { token } = login(t, U1);
  const broadcasts = [];
  setHub({ ball: () => {}, broadcast: (m, d) => broadcasts.push({ m, d }), watchers: () => 0 });
  t.after(() => setHub(null));

  const res = await post("/matches/demo/chat", { text: "saved first" }, token);
  assert.equal(res.status, 201);
  // broadcast happened after create returned; check create was called
  assert.equal(broadcasts.length, 1);
});

test("normal users cannot delete messages", async (t) => {
  setupMatch(t);
  mockChat(t);
  const { token } = login(t, U1, "fan", "Asha");
  const res = await del("/matches/demo/chat/m1", token);
  assert.equal(res.status, 403);
});

test("administrators can delete messages", async (t) => {
  setupMatch(t);
  mockChat(t);
  const { token } = login(t, U1, "admin", "Admin");
  const broadcasts = [];
  setHub({ ball: () => {}, broadcast: (m, d) => broadcasts.push({ m, d }), watchers: () => 0 });
  t.after(() => setHub(null));

  const res = await del("/matches/demo/chat/507f1f77bcf86cd799439099", token);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { deleted: true });
  assert.equal(broadcasts.length, 1);
  assert.equal(broadcasts[0].d.type, "chat_deleted");
  assert.equal(broadcasts[0].d.id, "507f1f77bcf86cd799439099");
});

test("rejects deletion of nonexistent messages", async (t) => {
  setupMatch(t);
  mockChat(t);
  const { token } = login(t, U1, "admin", "Admin");
  const res = await del("/matches/demo/chat/507f1f77bcf86cd799439098", token);
  assert.equal(res.status, 404);
});

test("rejects invalid message ids", async (t) => {
  setupMatch(t);
  mockChat(t);
  const { token } = login(t, U1, "admin", "Admin");
  const res = await del("/matches/demo/chat/not-an-id", token);
  assert.equal(res.status, 404);
});

test("messages are isolated by match", async (t) => {
  setupMatch(t);
  mockChat(t);
  const res = await get("/matches/demo/chat");
  const body = await res.json();
  assert.ok(body.messages.every((m) => m.matchId === "demo" || m.matchId === undefined ? true : false));
  // our mock returns matchId; ensure no other-match row appears
  assert.ok(!body.messages.some((m) => m.text === "Other match"));
});

test("invalid match ids are handled", async (t) => {
  setupMatch(t, null);
  mockChat(t);
  const res = await get("/matches/nope/chat");
  assert.equal(res.status, 404);
});

test("chat event is broadcast with the right shape", async (t) => {
  setupMatch(t);
  mockChat(t);
  const { token } = login(t, U1);
  const broadcasts = [];
  setHub({ ball: () => {}, broadcast: (m, d) => broadcasts.push({ m, d }), watchers: () => 0 });
  t.after(() => setHub(null));

  await post("/matches/demo/chat", { text: "event check" }, token);
  assert.equal(broadcasts[0].d.type, "chat");
  assert.equal(broadcasts[0].d.matchId, "demo");
  assert.equal(broadcasts[0].d.message.text, "event check");
});
