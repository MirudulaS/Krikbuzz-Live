
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import app from "../src/app.js";
import User from "../src/models/User.js";
import { signToken } from "../src/middleware/auth.js";
import Match from "../src/models/Match.js";

const ID = "507f1f77bcf86cd799439011";

// The database is faked, so these run without MongoDB.
process.env.JWT_SECRET = "test-secret";

let server, base;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://localhost:${server.address().port}`;
});

after(() => {
  server.close();
  server.closeAllConnections();
});

const post = (path, body, token) =>
  fetch(base + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });

const get = (path, token) =>
  fetch(base + path, {
    headers: token
      ? { Authorization: `Bearer ${token}` }
      : {},
  });

// --------------------------------------------------
// SIGNUP
// --------------------------------------------------

test("signup ignores role and never returns the hash", async (t) => {
  t.mock.method(User, "create", async (d) => ({
    _id: ID,
    role: "fan",
    ...d,
  }));

  const res = await post("/api/auth/signup", {
    email: "A@x.com",
    password: "password123",
    name: "A",
    role: "admin",
  });

  const body = await res.json();

  assert.equal(res.status, 201);
  assert.equal(body.user.role, "fan");
  assert.equal(body.user.email, "a@x.com");
  assert.equal(body.user.passwordHash, undefined);
});

test("signup rejects bad input", async () => {
  const res = await post("/api/auth/signup", {
    email: { $ne: null },
    password: "password123",
    name: "A",
  });

  assert.equal(res.status, 400);
});

test("duplicate email returns 409", async (t) => {
  t.mock.method(User, "create", async () => {
    throw Object.assign(new Error("dup"), { code: 11000 });
  });

  const res = await post("/api/auth/signup", {
    email: "a@x.com",
    password: "password123",
    name: "A",
  });

  assert.equal(res.status, 409);
});

test("signup rejects a short password", async () => {
  const res = await post("/api/auth/signup", {
    email: "a@x.com",
    password: "short",
    name: "A",
  });

  assert.equal(res.status, 400);
});

test("signup trims and lowercases the email; bad emails are rejected", async (t) => {
  let saved;

  t.mock.method(User, "create", async (d) => {
    saved = d;
    return { _id: ID, role: "fan", ...d };
  });

  const ok = await post("/api/auth/signup", {
    email: "  Mix@Case.COM ",
    password: "password123",
    name: " Mi ",
  });

  assert.equal(ok.status, 201);
  assert.equal(saved.email, "mix@case.com");
  assert.equal(saved.name, "Mi");

  for (const email of ["plain", "a@b", "a b@c.com", ""]) {
    const res = await post("/api/auth/signup", {
      email,
      password: "password123",
      name: "A",
    });

    assert.equal(res.status, 400, email);
  }
});

test("a fan cannot promote themselves through signup or login", async (t) => {
  t.mock.method(User, "create", async (d) => ({
    _id: ID,
    role: "fan",
    ...d,
  }));

  const res = await post("/api/auth/signup", {
    email: "a@x.com",
    password: "password123",
    name: "A",
    role: "admin",
    isAdmin: true,
  });

  assert.equal((await res.json()).user.role, "fan");
});

// --------------------------------------------------
// LOGIN
// --------------------------------------------------

test("login rejects an unknown email", async (t) => {
  t.mock.method(User, "findOne", () => ({
    select: async () => null,
  }));

  const res = await post("/api/auth/login", {
    email: "no@x.com",
    password: "password123",
  });

  assert.equal(res.status, 401);
});

test("login: right password 200, wrong password 401", async (t) => {
  const user = {
    _id: ID,
    name: "A",
    email: "a@x.com",
    role: "fan",
    passwordHash: await bcrypt.hash("password123", 4),
  };

  t.mock.method(User, "findOne", () => ({
    select: async () => user,
  }));

  const good = await post("/api/auth/login", {
    email: "a@x.com",
    password: "password123",
  });

  assert.equal(good.status, 200);
  assert.ok((await good.json()).token);

  const bad = await post("/api/auth/login", {
    email: "a@x.com",
    password: "wrongpass1",
  });

  assert.equal(bad.status, 401);
});

// --------------------------------------------------
// CURRENT AUTHENTICATED USER
// --------------------------------------------------

test("GET /api/auth/me returns the current authenticated user without password hash", async (t) => {
  const user = {
    _id: ID,
    name: "Test Fan",
    email: "fan@example.com",
    role: "fan",
    passwordHash: "secret-hash",
  };

  t.mock.method(User, "findById", async () => user);

  const token = signToken({ _id: ID });
  const res = await get("/api/auth/me", token);
  const body = await res.json();

  assert.equal(res.status, 200);

  assert.deepEqual(body, {
    user: {
      id: ID,
      name: "Test Fan",
      email: "fan@example.com",
      role: "fan",
    },
  });

  assert.equal(body.user.passwordHash, undefined);
});

test("GET /api/auth/me rejects missing token", async () => {
  const res = await get("/api/auth/me");

  assert.equal(res.status, 401);
});

test("GET /api/auth/me rejects invalid token", async () => {
  const invalidToken = jwt.sign(
    { sub: ID },
    "wrong-secret"
  );

  const res = await get("/api/auth/me", invalidToken);

  assert.equal(res.status, 401);
});

test("GET /api/auth/me rejects a deleted user", async (t) => {
  t.mock.method(User, "findById", async () => null);

  const token = signToken({ _id: ID });
  const res = await get("/api/auth/me", token);

  assert.equal(res.status, 401);
});

// --------------------------------------------------
// AUTHORIZATION AND TOKEN SECURITY
// --------------------------------------------------

test("admin route: 401, 403, then allowed", async (t) => {
  // Unauthenticated users must be rejected.
  assert.equal(
    (await post("/api/matches/demo/simulate", {})).status,
    401
  );

  let role = "fan";

  t.mock.method(User, "findById", async () => ({
    _id: ID,
    role,
  }));

  const token = signToken({ _id: ID });

  // Fans must not access simulator controls.
  assert.equal(
    (await post("/api/matches/demo/simulate", {}, token)).status,
    403
  );

  t.mock.method(Match, "findById", () => ({
    lean: async () => ({ _id: "demo" }),
  }));

  t.mock.method(Match, "updateOne", async () => ({
    modifiedCount: 1,
  }));

  // Admins should be allowed to stop the simulator.
  role = "admin";

  const response = await post(
    "/api/matches/demo/simulate",
    { action: "stop" },
    token
  );

  assert.equal(response.status, 200);

  assert.deepEqual(await response.json(), {
    running: false,
  });
});

test("forged, expired and malformed tokens are rejected", async () => {
  const tokens = [
    jwt.sign({ sub: ID }, "wrong-secret"),
    jwt.sign({ sub: ID }, "test-secret", { expiresIn: -10 }),
    jwt.sign({ sub: "not-an-id" }, "test-secret"),
  ];

  for (const token of tokens) {
    const res = await post(
      "/api/matches/demo/simulate",
      {},
      token
    );

    assert.equal(res.status, 401);
  }
});

test("database failure during auth returns 500", async (t) => {
  t.mock.method(console, "error", () => {});

  t.mock.method(User, "findById", async () => {
    throw new Error("db down");
  });

  const res = await post(
    "/api/matches/demo/simulate",
    {},
    signToken({ _id: ID })
  );

  assert.equal(res.status, 500);
});

// --------------------------------------------------
// APPLICATION AND ERROR HANDLING
// --------------------------------------------------

test("health check works", async () => {
  const res = await fetch(base + "/api/health");

  assert.deepEqual(await res.json(), {
    status: "ok",
  });
});

test("unknown route returns a JSON 404", async () => {
  const res = await fetch(base + "/api/nope");

  assert.equal(res.status, 404);
  assert.ok((await res.json()).error);
});

test("invalid JSON returns 400", async () => {
  const res = await fetch(base + "/api/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: "{bad",
  });

  assert.equal(res.status, 400);
});

test("oversized body returns 413", async () => {
  const res = await post("/api/auth/signup", {
    name: "a".repeat(20000),
  });

  assert.equal(res.status, 413);
});

// Keep last: it uses up the login limit.
test("repeated failed logins are rate limited", async (t) => {
  t.mock.method(User, "findOne", () => ({
    select: async () => null,
  }));

  let status;

  for (let i = 0; i < 25; i++) {
    status = (
      await post("/api/auth/login", {
        email: "no@x.com",
        password: "password123",
      })
    ).status;
  }

  assert.equal(status, 429);
});
