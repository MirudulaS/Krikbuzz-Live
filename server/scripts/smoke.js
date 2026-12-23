
import "dotenv/config";

// Usage:
// node scripts/smoke.js
// node scripts/smoke.js https://your-backend-url

const base = process.argv[2] || "http://localhost:5000";

const post = (path, body, token) =>
  fetch(base + path, {
    method: "POST",
    signal: AbortSignal.timeout(60000),
    headers: {
      "Content-Type": "application/json",
      ...(token && {
        Authorization: `Bearer ${token}`,
      }),
    },
    body: JSON.stringify(body),
  });

const assert = (label, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${label} ${detail}`);

  if (!ok) {
    process.exitCode = 1;
  }
};

const check = (label, response, expected) => {
  assert(
    label,
    response.status === expected,
    `(got ${response.status}, expected ${expected})`
  );
};

async function run() {
  const credentials = {
    email: `fan${Date.now()}@test.com`,
    password: "password123",
  };

  // Signup.
  const signup = await post(
    "/api/auth/signup",
    {
      ...credentials,
      name: "Test Fan",
      role: "admin",
    }
  );

  check("Signup", signup, 201);

  const fan = await signup.json();

  assert("Token returned", Boolean(fan.token));
  assert(
    "User role cannot be escalated",
    fan.user?.role === "fan"
  );

  // Duplicate signup.
  check(
    "Duplicate signup",
    await post("/api/auth/signup", {
      ...credentials,
      name: "Again",
    }),
    409
  );

  // Successful login.
  const login = await post(
    "/api/auth/login",
    credentials
  );

  check("Login", login, 200);

  // Wrong password.
  check(
    "Wrong password",
    await post("/api/auth/login", {
      ...credentials,
      password: "wrongpass1",
    }),
    401
  );

  // Admin route protection.
  check(
    "Simulator without token",
    await post("/api/matches/demo/simulate", {}),
    401
  );

  check(
    "Simulator with invalid token",
    await post(
      "/api/matches/demo/simulate",
      {},
      "bad.token.here"
    ),
    401
  );

  check(
    "Simulator as fan",
    await post(
      "/api/matches/demo/simulate",
      {},
      fan.token
    ),
    403
  );

  // Admin credentials.
  const {
    ADMIN_EMAIL: email,
    ADMIN_PASSWORD: password,
  } = process.env;

  assert(
    "Admin credentials configured",
    Boolean(email && password)
  );

  if (!email || !password) {
    return;
  }

  const adminLogin = await post(
    "/api/auth/login",
    { email, password }
  );

  check("Admin login", adminLogin, 200);

  if (adminLogin.status !== 200) {
    return;
  }

  const admin = await adminLogin.json();

  check(
    "Simulator start as admin (run npm run seed first)",
    await post(
      "/api/matches/demo/simulate",
      {},
      admin.token
    ),
    200
  );

  const status = await fetch(base + "/api/matches/demo/simulate");
  check("Simulator status", status, 200);
  assert("Simulator is running", (await status.json()).running === true);
}

run().catch((err) => {
  console.error("FAIL Smoke test crashed:", err.message);
  process.exitCode = 1;
});