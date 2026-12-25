import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { parseOrigins, parseTrustProxy, buildCors } from "../src/config.js";

test("origins: default, list and trailing slash", () => {
  assert.deepEqual(parseOrigins(undefined), ["http://localhost:5173"]);
  assert.deepEqual(parseOrigins("https://a.app/, https://b.app"), ["https://a.app", "https://b.app"]);
});

test("origins: invalid values stop the server", () => {
  for (const bad of ["a.app", "https://a.app/path", "ftp://a.app", "*"]) {
    assert.throws(() => parseOrigins(bad), /invalid origin/, bad);
  }
});

test("trust proxy: defaults by environment, validates numbers", () => {
  assert.equal(parseTrustProxy(undefined, true), 1);
  assert.equal(parseTrustProxy(undefined, false), 0);
  assert.equal(parseTrustProxy("2", true), 2);
  for (const bad of ["abc", "-1", "1.5", "99"]) assert.throws(() => parseTrustProxy(bad, true), /TRUST_PROXY/, bad);
});

test("CORS allows listed and header-less requests, blocks others", async (t) => {
  const app = express();
  app.use(buildCors(["https://good.app"]));
  app.get("/", (req, res) => res.json({ ok: true }));
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => server.close());
  const url = `http://localhost:${server.address().port}/`;

  const header = async (origin) =>
    (await fetch(url, { headers: origin ? { Origin: origin } : {} })).headers.get("access-control-allow-origin");

  assert.equal(await header("https://good.app"), "https://good.app");
  assert.equal(await header("https://evil.app"), null);
  assert.equal((await fetch(url)).status, 200);
});

test("duplicate origins are removed", () => {
  assert.deepEqual(parseOrigins("https://a.app,https://a.app/"), ["https://a.app"]);
});