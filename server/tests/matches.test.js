
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import Match from "../src/models/Match.js";

let server, base;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://localhost:${server.address().port}`;
});

after(() => server.close());

const fakeFind = (rows) => () => ({
  sort: () => ({
    lean: async () => rows,
  }),
});

test("lists matches with id instead of _id", async (t) => {
  t.mock.method(Match, "find", fakeFind([{ _id: "demo", title: "Demo" }]));

  const res = await fetch(base + "/api/matches");

  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {
    matches: [{ id: "demo", title: "Demo" }],
  });
});

test("returns an empty list when there are no matches", async (t) => {
  t.mock.method(Match, "find", fakeFind([]));

  const res = await fetch(base + "/api/matches");

  assert.deepEqual(await res.json(), { matches: [] });
});

test("a match needs exactly two teams", async () => {
  const bad = new Match({
    _id: "x",
    title: "Valid title",
    teams: ["One"],
  });

  await assert.rejects(
    bad.validate(),
    (err) => {
      assert.ok(err.errors.teams);
      return true;
    }
  );
});

test("a database failure returns a JSON 500", async (t) => {
  t.mock.method(console, "error", () => {});
  t.mock.method(Match, "find", () => {
    throw new Error("db down");
  });

  const res = await fetch(base + "/api/matches");

  assert.equal(res.status, 500);
  assert.ok((await res.json()).error);
});

test("a match needs two different teams", async () => {
  const same = new Match({
    _id: "x",
    title: "Valid title",
    teams: ["Reds", " reds "],
  });

  await assert.rejects(
    same.validate(),
    (err) => {
      assert.ok(err.errors.teams);
      return true;
    }
  );

  const valid = new Match({
    _id: "x",
    title: "Valid title",
    teams: ["Reds", "Blues"],
  });

  await valid.validate();
});

test("match fields are checked", async () => {
  const errs = async (o) => {
    const match = new Match({
      _id: "x",
      title: "Valid title",
      teams: ["A", "B"],
      ...o,
    });

    try {
      await match.validate();
      return {};
    } catch (err) {
      return err.errors ?? {};
    }
  };

  assert.ok((await errs({ title: "ab" })).title);
  assert.ok((await errs({ title: "x".repeat(101) })).title);

  const blankTeam = await errs({ teams: ["A", "   "] });
  assert.ok(blankTeam["teams.1"] || blankTeam.teams);

  assert.ok((await errs({ teams: ["A", "B", "C"] })).teams);
  assert.ok((await errs({ oversPerInnings: 0 })).oversPerInnings);
  assert.ok((await errs({ oversPerInnings: 51 })).oversPerInnings);
  assert.ok((await errs({ oversPerInnings: 10.5 })).oversPerInnings);
  assert.ok((await errs({ status: "paused" })).status);
  assert.ok((await errs({ _id: "Bad Id!" }))._id);

  assert.deepEqual(await errs({}), {});
});

test("match title and team names are trimmed", () => {
  const m = new Match({
    _id: "x",
    title: "  Final  ",
    teams: [" A ", " B "],
  });

  assert.equal(m.title, "Final");
  assert.deepEqual([...m.teams], ["A", "B"]);
});