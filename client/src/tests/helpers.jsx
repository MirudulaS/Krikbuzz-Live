import { vi } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../modules/auth/context/AuthContext.jsx";
import AppRoutes from "../app/router.jsx";
import { computeScorecard } from "../modules/match-centre/utils/scorecard.js";

export const DEMO_MATCH = {
  id: "demo",
  title: "Demo Match",
  teams: ["Chennai Challengers", "Mumbai Mavericks"],
  oversPerInnings: 20,
  status: "live",
};

export const FAN = { id: "507f1f77bcf86cd799439011", name: "Asha Fan", email: "fan@example.com", role: "fan" };
export const ADMIN = { id: "507f1f77bcf86cd799439012", name: "Ari Admin", email: "admin@example.com", role: "admin" };

export function makeToken({ expOffsetSeconds = 3600, sub = "507f1f77bcf86cd799439011" } = {}) {
  const encode = (obj) =>
    btoa(JSON.stringify(obj)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
    sub,
    exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
  })}.sig`;
}

export function seedSession(user, { expOffsetSeconds = 3600 } = {}) {
  const token = makeToken({ expOffsetSeconds });
  sessionStorage.setItem("krikbuzz.session", JSON.stringify({ token, user }));
  return token;
}

export function ballData(seq, overrides = {}) {
  const extraType = overrides.extras?.type ?? "none";
  const legal = extraType !== "wide" && extraType !== "noball";
  return {
    matchId: "demo",
    seq,
    cycle: 1,
    innings: 1,
    over: 0,
    ball: seq,
    legal,
    batter: "Arjun Rao",
    bowler: "Manoj Pillai",
    runs: 0,
    extras: { type: "none", runs: 0 },
    commentary: `Delivery ${seq}`,
    ...overrides,
  };
}

export function liveFromBalls(balls, overrides = {}) {
  const innings = overrides.innings ?? 1;
  const cycle = overrides.cycle ?? 1;
  const inningsBalls = balls.filter((ball) => ball.innings === innings);
  const lastSeq = balls.length ? Math.max(...balls.map((ball) => ball.seq)) : 0;
  const firstRuns = computeScorecard(balls.filter((ball) => ball.innings === 1)).runs;
  const defaultTarget = innings === 2 ? firstRuns + 1 : null;
  return {
    cycle,
    innings,
    complete: false,
    batting: DEMO_MATCH.teams[innings - 1],
    bowling: DEMO_MATCH.teams[2 - innings],
    striker: "Arjun Rao",
    nonStriker: "Vikram Iyer",
    score: computeScorecard(inningsBalls),
    target: overrides.target !== undefined ? overrides.target : defaultTarget,
    lastSeq,
    ...overrides,
  };
}

// Replaces global fetch. The handler receives { url, method, body, headers }
// and returns a body, or { status, body }, or throws for a network error.


export function mockFetch(handler) {
  const calls = [];

  const fn = vi.fn(async (input, options = {}) => {
    const url = typeof input === "string" ? input : String(input?.url ?? input);
    const method = options.method ?? "GET";
    const body = options.body !== undefined ? JSON.parse(options.body) : undefined;
    const headers = options.headers ?? {};

    calls.push({ url, method, body, headers });

    let result = await handler({ url, method, body, headers });

    // Default responses for the new idol and notification endpoints so existing
    // match-page tests keep working without each test mocking them.
    const is404 = result && typeof result === "object" && "status" in result && result.status === 404;
    if (result === undefined || is404) {
      if (url.startsWith("/api/matches/") && url.endsWith("/players")) {
        result = { players: [] };
      } else if (url.startsWith("/api/matches/") && url.includes("/idols/performance")) {
        result = {
          matchId: "demo",
          players: [],
          generatedAt: new Date().toISOString(),
          lastSeq: 0,
        };
      } else if (url.startsWith("/api/matches/") && url.endsWith("/idols")) {
        if (method === "GET") result = { playerIds: [], players: [] };
        else result = { playerIds: [], players: [] };
      } else if (url.startsWith("/api/notifications/preferences")) {
        result = { preferences: { inApp: true, browser: false, celebrations: true } };
      } else if (url.startsWith("/api/notifications") && method === "GET") {
        result = { notifications: [], unreadCount: 0 };
      } else if (url.startsWith("/api/notifications") && method === "PATCH") {
        result = { read: true };
      }
    }

    let status =
      result &&
      typeof result === "object" &&
      "status" in result &&
      "body" in result
        ? result.status
        : 200;

    let payload =
      result &&
      typeof result === "object" &&
      "status" in result &&
      "body" in result
        ? result.body
        : result;

    // Restore the seeded user for successful session verification.
    // Preserve explicit 401 and other error responses.
    if (
      url === "/api/auth/me" &&
      (status === 404 || (status === 200 && !payload?.user))
    ) {
      const saved = JSON.parse(
        sessionStorage.getItem("krikbuzz.session") || "null",
      );

      if (saved?.user) {
        status = 200;
        payload = { user: saved.user };
      }
    }

    const text = payload === undefined ? "" : JSON.stringify(payload);

    return {
      ok: status >= 200 && status < 300,
      status,
      text: async () => text,
      json: async () => payload,
    };
  });

  vi.stubGlobal("fetch", fn);
  return { fn, calls };
}



export class FakeWebSocket {
  static instances = [];

  static reset() {
    FakeWebSocket.instances = [];
  }

  static get last() {
    return FakeWebSocket.instances.at(-1) ?? null;
  }

  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.sent = [];
    this.closed = false;
    this.onopen = null;
    this.onmessage = null;
    this.onclose = null;
    this.onerror = null;
    FakeWebSocket.instances.push(this);
  }

  open() {
    this.readyState = 1;
    if (this.onopen) this.onopen({ type: "open" });
  }

  receive(data) {
    if (this.onmessage) this.onmessage({ data: typeof data === "string" ? data : JSON.stringify(data) });
  }

  send(data) {
    this.sent.push(data);
  }

  close(code = 1000, reason = "") {
    if (this.closed) return;
    this.closed = true;
    this.readyState = 3;
    if (this.onclose) this.onclose({ code, reason });
  }

  serverClose(code = 1006) {
    this.readyState = 3;
    if (this.onclose) this.onclose({ code });
  }
}

export function renderApp(initialEntries = ["/"]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
}
