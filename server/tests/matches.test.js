import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import Match from "../src/models/Match.js";

let server, base;
before(() => {
  server = app.listen(0);
  base = `http://localhost:${server.address().port}`;
});
after(() => server.close());

const fakeFind = (rows) => () => ({ sort: () => ({ lean: async () => rows }) });

test("lists matches with id instead of _id", async (t) => {
  t.mock.method(Match, "find", fakeFind([{ _id: "demo", title: "Demo" }]));
  const res = await fetch(base + "/api/matches");
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { matches: [{ id: "demo", title: "Demo" }] });
});

test("returns an empty list when there are no matches", async (t) => {
  t.mock.method(Match, "find", fakeFind([]));
  const res = await fetch(base + "/api/matches");
  assert.deepEqual(await res.json(), { matches: [] });
});

test("a match needs exactly two teams", () => {
  const bad = new Match({ _id: "x", title: "Valid title", teams: ["One"] });
  assert.ok(bad.validateSync().errors.teams);
});

test("a database failure returns a JSON 500", async (t) => {
  t.mock.method(console, "error", () => {});
  t.mock.method(Match, "find", () => { throw new Error("db down"); });
  const res = await fetch(base + "/api/matches");
  assert.equal(res.status, 500);
  assert.ok((await res.json()).error);
});

test("a match needs two different teams", () => {
  const same = new Match({ _id: "x", title: "Valid title", teams: ["Reds", " reds "] });
  assert.ok(same.validateSync().errors.teams);
  assert.equal(new Match({ _id: "x", title: "Valid title", teams: ["Reds", "Blues"] }).validateSync(), undefined);
});

test("match fields are checked", () => {
  const errs = (o) => new Match({ _id: "x", title: "Valid title", teams: ["A", "B"], ...o }).validateSync()?.errors ?? {};
  assert.ok(errs({ title: "ab" }).title);
  assert.ok(errs({ title: "x".repeat(101) }).title);
  assert.ok(errs({ teams: ["A", "   "] })["teams.1"] || errs({ teams: ["A", "   "] }).teams);
  assert.ok(errs({ teams: ["A", "B", "C"] }).teams);
  assert.ok(errs({ oversPerInnings: 0 }).oversPerInnings);
  assert.ok(errs({ oversPerInnings: 51 }).oversPerInnings);
  assert.ok(errs({ oversPerInnings: 10.5 }).oversPerInnings);
  assert.ok(errs({ status: "paused" }).status);
  assert.ok(errs({ _id: "Bad Id!" })._id);
  assert.deepEqual(errs({}), {});
});

test("match title and team names are trimmed", () => {
  const m = new Match({ _id: "x", title: "  Final  ", teams: [" A ", " B "] });
  assert.equal(m.title, "Final");
  assert.deepEqual([...m.teams], ["A", "B"]);
});