import { test } from "node:test";
import assert from "node:assert/strict";
import Ball from "../src/models/Ball.js";
import Prediction from "../src/models/Prediction.js";
import { bucketOf, pointsFor, openOver, overResult, settle } from "../src/services/predictions.js";
import { templateCommentary, isSafeLine, llmCommentary } from "../src/services/commentary.js";
import { moderate } from "../src/services/moderation.js";
import { pickTool } from "../src/services/askTools.js";
import { askLLM } from "../src/services/llm.js";

const ball = (o) => ({
  seq: 1, cycle: 1, innings: 1, over: 0, ball: 1, legal: true, batter: "Arjun Rao", bowler: "Ramesh Yadav",
  runs: 1, extras: { type: "none", runs: 0 }, createdAt: new Date(1000), ...o,
});
const over = (n, o) => Array.from({ length: 6 }, (_, i) => ball({ over: n, ball: i + 1, ...o }));

test("10 points for the right bucket, 3 for a neighbour, else 0", () => {
  assert.deepEqual([0, 5, 6, 10, 11, 36].map(bucketOf), ["0-5", "0-5", "6-10", "6-10", "11+", "11+"]);
  assert.deepEqual([3, 8, 14].map((r) => pointsFor("0-5", r)), [10, 3, 0]);
});

test("the open over is always one that has not started", () => {
  assert.equal(openOver([], 20).over, 0);
  assert.equal(openOver([ball({})], 20).over, 1);
  assert.equal(openOver(over(0), 20).over, 1);
  const wide = ball({ over: 1, ball: 0, legal: false, runs: 0, extras: { type: "wide", runs: 1 } });
  assert.equal(openOver([...over(0), wide], 20).over, 2);
  assert.deepEqual(openOver([ball({})], 1), { cycle: 1, innings: 2, over: 0 });
});

test("an over is scored when complete, and voided if it was never bowled", () => {
  const target = { cycle: 1, innings: 1, over: 0 };
  assert.equal(overResult(target, [ball({})], ball({})), null);
  assert.equal(overResult(target, over(0), ball({})).runs, 6);
  assert.equal(overResult(target, [], ball({ innings: 2 })).status, "void");
});

test("settling scores on-time predictions and voids late ones", async (t) => {
  const list = over(0);
  const base = { cycle: 1, innings: 1, over: 0, bucket: "6-10" };
  t.mock.method(Prediction, "find", () => ({
    lean: async () => [
      { _id: 1, ...base, createdAt: new Date(500) },
      { _id: 2, ...base, createdAt: new Date(2000) },
    ],
  }));
  t.mock.method(Ball, "findOne", () => ({ sort: () => ({ lean: async () => list.at(-1) }) }));
  t.mock.method(Ball, "find", () => ({ sort: () => ({ lean: async () => list }) }));
  const update = t.mock.method(Prediction, "updateOne", async () => ({}));
  assert.equal(await settle("demo"), 2);
  assert.deepEqual(update.mock.calls.map((c) => c.arguments[1].$set), [
    { status: "scored", points: 10, actualRuns: 6 },
    { status: "void", points: 0 },
  ]);
});

test("template commentary matches the ball", () => {
  assert.match(templateCommentary(ball({ runs: 4 })), /FOUR/);
  assert.match(templateCommentary(ball({ runs: 0, wicket: { kind: "caught", playerOut: "Arjun Rao" } })), /OUT! Arjun Rao is caught/);
  assert.match(templateCommentary(ball({ runs: 0, extras: { type: "wide", runs: 1 } })), /Wide ball, 1 run\./);
});

test("LLM lines that contradict the ball are rejected", () => {
  assert.ok(isSafeLine("Cracking shot, races to the fence!", ball({ runs: 4 })));
  assert.ok(!isSafeLine("That is a huge six!", ball({ runs: 4 })));
  assert.ok(!isSafeLine("He is bowled!", ball({ runs: 4 })));
  assert.ok(!isSafeLine("That makes 50 for him.", ball({ runs: 4 })));
});

test("LLM failures fall back quietly, and the key is sent only in a header", async (t) => {
  process.env.GEMINI_API_KEY = "test-key";
  t.after(() => delete process.env.GEMINI_API_KEY);
  t.mock.method(console, "error", () => {});
  let sent;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    sent = { url, options };
    throw new Error("timeout");
  });
  assert.equal(await askLLM("s", "q"), null);
  assert.equal(await llmCommentary(ball({ commentary: "x" })), null);
  assert.equal(await moderate("nice shot"), null);
  assert.equal(await pickTool("Tell me something odd"), null);
  assert.ok(!sent.url.includes("test-key"));
  assert.equal(sent.options.headers["x-goog-api-key"], "test-key");
});

test("the LLM can only choose a known tool", async (t) => {
  process.env.GEMINI_API_KEY = "test-key";
  t.after(() => delete process.env.GEMINI_API_KEY);
  let reply = "get_score";
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    json: async () => ({ candidates: [{ content: { parts: [{ text: reply }] } }] }),
  }));
  assert.equal(await pickTool("How are we doing?"), "get_score");
  reply = "drop_database";
  assert.equal(await pickTool("How are we doing?"), null);
});
