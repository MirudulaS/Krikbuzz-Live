import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import WebSocket from "ws";
import Match from "../src/models/Match.js";
import Ball from "../src/models/Ball.js";
import { createHub } from "../src/services/websocket.js";

const rows = [];
const ball = (seq) => ({ matchId: "demo", seq, runs: 1 });
let server, hub, base;
let gate = null; // lets a test hold a database read open

before(async () => {
  Match.exists = async ({ _id }) => (_id === "demo" ? { _id } : null);
  Ball.findOne = () => ({ sort: () => ({ lean: async () => rows.at(-1) ?? null }) });
  Ball.find = (f) => {
    let max = Infinity;
    const query = {
      sort: () => query,
      limit: (n) => ((max = n), query),
      lean: async () => {
        await gate;
        return rows.filter((r) => r.seq > f.seq.$gt).slice(0, max);
      },
    };
    return query;
  };
  server = http.createServer();
  hub = createHub({ server, origins: ["http://localhost:5173"] });
  await new Promise((resolve) => server.listen(0, resolve));
  base = `ws://localhost:${server.address().port}/ws`;
});
after(() => {
  hub.close();
  server.close();
  server.closeAllConnections();
});

function connect(t, query, options) {
  const ws = new WebSocket(`${base}?${query}`, options);
  const messages = [];
  ws.on("message", (raw) => messages.push(JSON.parse(raw)));
  t.after(() => ws.terminate());
  const until = async (check) => {
    for (let i = 0; i < 200 && !check(messages); i++) await new Promise((r) => setTimeout(r, 5));
    assert.ok(check(messages), JSON.stringify(messages));
  };
  return { ws, messages, until, open: () => new Promise((r, j) => ws.once("open", r).once("error", j)) };
}
const seqs = (list) => list.filter((m) => m.type === "ball").map((m) => m.seq);
const publish = (seq) => {
  rows.push(ball(seq));
  hub.ball(ball(seq));
};

test("replays missed balls, then sends live ones in order without duplicates", async (t) => {
  rows.length = 0;
  rows.push(ball(1), ball(2), ball(3));
  const c = connect(t, "matchId=demo&since=1");
  await c.until((m) => m.some((x) => x.type === "synced"));
  publish(4);
  hub.ball(ball(4)); // repeated
  publish(5);
  await c.until((m) => seqs(m).includes(5));
  assert.deepEqual(seqs(c.messages), [2, 3, 4, 5]);
});

test("a gap is filled from the database before the newer ball", async (t) => {
  rows.length = 0;
  rows.push(ball(1));
  const c = connect(t, "matchId=demo&since=1");
  await c.until((m) => m.length === 1);
  rows.push(ball(2), ball(3)); // saved but never announced
  publish(4);
  await c.until((m) => seqs(m).includes(4));
  assert.deepEqual(seqs(c.messages), [2, 3, 4]);
});

test("several clients get the same ball, and clients cannot publish", async (t) => {
  rows.length = 0;
  const a = connect(t, "matchId=demo");
  const b = connect(t, "matchId=demo");
  await Promise.all([a.open(), b.open()]);
  a.ws.send(JSON.stringify({ type: "ball", seq: 99, runs: 6 }));
  await a.until((m) => m.some((x) => x.type === "error"));
  publish(1);
  await b.until((m) => seqs(m).length === 1);
  await a.until((m) => seqs(m).length === 1);
  assert.deepEqual(seqs(b.messages), [1]);
});

test("bad match, bad since and unknown origin are refused", async (t) => {
  for (const [query, options, status] of [
    ["matchId=nope", {}, 404],
    ["matchId=demo&since=-1", {}, 400],
    ["matchId=demo", { origin: "https://evil.example" }, 403],
  ]) {
    await assert.rejects(connect(t, query, options).open(), new RegExp(String(status)));
  }
});

test("oversized messages and floods close the connection", async (t) => {
  for (const [spam, code] of [[["x".repeat(2000)], 1009], [Array(30).fill('{"type":"ping"}'), 1008]]) {
    const c = connect(t, "matchId=demo");
    await c.open();
    const closed = new Promise((resolve) => c.ws.on("close", resolve));
    spam.forEach((m) => c.ws.send(m));
    assert.equal(await closed, code);
  }
});

test("balls saved while a replay is still reading arrive once, in order", async (t) => {
  rows.length = 0;
  for (let seq = 1; seq <= 5; seq++) rows.push(ball(seq));
  let release;
  gate = new Promise((resolve) => (release = resolve));
  t.after(() => (gate = null));
  const c = connect(t, "matchId=demo&since=2");
  await c.open();
  publish(6);
  publish(7);
  release();
  await c.until((m) => seqs(m).includes(7));
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(seqs(c.messages), [3, 4, 5, 6, 7]);
});

test("a long history is replayed completely", async (t) => {
  rows.length = 0;
  const text = "x".repeat(250);
  for (let seq = 1; seq <= 12000; seq++) rows.push({ ...ball(seq), commentary: text });
  const c = connect(t, "matchId=demo&since=0");
  const done = new Promise((resolve, reject) => {
    c.ws.on("close", (code) => reject(new Error(`closed ${code}`)));
    c.ws.on("message", (raw) => JSON.parse(raw).type === "synced" && resolve());
  });
  await done;
  assert.equal(seqs(c.messages).length, 12000);
});
