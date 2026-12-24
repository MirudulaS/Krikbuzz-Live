import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { LiveSocket, backoffDelay, wsUrl } from "../modules/live-engine/services/liveSocket.js";
import { FakeWebSocket } from "./helpers.jsx";

const liveSockets = [];

function makeSocket() {
  const statuses = [];
  const messages = [];
  let since = 5;
  const socket = new LiveSocket({ WebSocketImpl: FakeWebSocket, windowImpl: window });
  liveSockets.push(socket);
  socket.connect({
    matchId: "demo",
    since,
    getSince: () => since,
    onMessage: (message) => messages.push(message),
    onStatus: (status) => statuses.push(status),
  });
  return {
    socket,
    statuses,
    messages,
    setSince: (value) => {
      since = value;
    },
  };
}

describe("M3 backoff and URL", () => {
  it("uses the retry schedule 1s, 2s, 4s, 8s, up to 30s with jitter", () => {
    expect(backoffDelay(0, 0.5)).toBe(1000);
    expect(backoffDelay(1, 0.5)).toBe(2000);
    expect(backoffDelay(2, 0.5)).toBe(4000);
    expect(backoffDelay(3, 0.5)).toBe(8000);
    expect(backoffDelay(4, 0.5)).toBe(16000);
    expect(backoffDelay(5, 0.5)).toBe(30000);
    expect(backoffDelay(20, 0.5)).toBe(30000);
    expect(backoffDelay(0, 0)).toBe(800);
    expect(backoffDelay(0, 1)).toBe(1200);
    expect(backoffDelay(5, 1)).toBe(30000);
  });

  it("builds the backend WebSocket URL without any token", () => {
    const url = wsUrl({ matchId: "demo", since: 42 });
    expect(url).toContain("/ws?matchId=demo&since=42");
    expect(url).not.toMatch(/token|auth|jwt/i);
    expect(wsUrl({ matchId: "demo", since: -1 })).toBe(wsUrl({ matchId: "demo", since: -1 }));
    expect(wsUrl({ matchId: "demo", since: -1 })).not.toContain("since=");
  });
});

describe("M3 connection manager", () => {
  beforeEach(() => {
    FakeWebSocket.reset();
    vi.useFakeTimers();
  });

  afterEach(() => {
    for (const socket of liveSockets) socket.disconnect();
    liveSockets.length = 0;
    vi.useRealTimers();
  });

  it("opens one connection, reports status and passes parsed messages", () => {
    const { statuses, messages } = makeSocket();
    expect(FakeWebSocket.instances).toHaveLength(1);
    expect(FakeWebSocket.last.url).toContain("matchId=demo&since=5");
    expect(statuses).toEqual(["connecting"]);

    FakeWebSocket.last.open();
    expect(statuses).toEqual(["connecting", "connected"]);

    FakeWebSocket.last.receive({ type: "ball", seq: 6 });
    FakeWebSocket.last.receive("not json");
    FakeWebSocket.last.receive([1, 2]);
    expect(messages).toEqual([{ type: "ball", seq: 6 }]);
  });

  it("reconnects with backoff and the latest seq after an unexpected close", () => {
    const { statuses, setSince } = makeSocket();
    const first = FakeWebSocket.last;
    first.open();
    setSince(7);

    first.serverClose();
    expect(statuses.at(-1)).toBe("reconnecting");
    expect(FakeWebSocket.instances).toHaveLength(1);

    vi.advanceTimersByTime(1200);
    expect(FakeWebSocket.instances).toHaveLength(2);
    expect(FakeWebSocket.last.url).toContain("since=7");

    FakeWebSocket.last.open();
    expect(statuses.at(-1)).toBe("connected");
  });

  it("schedules only one reconnect attempt at a time", () => {
    const { socket } = makeSocket();
    const first = FakeWebSocket.last;
    first.open();
    first.serverClose();
    vi.advanceTimersByTime(500);
    socket.disconnect();
    vi.advanceTimersByTime(1200);
    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  it("keeps increasing the delay on repeated failed attempts", () => {
    makeSocket();
    FakeWebSocket.last.open();
    FakeWebSocket.last.serverClose();
    vi.advanceTimersByTime(1200);
    const second = FakeWebSocket.last;
    expect(FakeWebSocket.instances).toHaveLength(2);

    // The second attempt was created, but failed before opening.
    second.serverClose();
    vi.advanceTimersByTime(1200);
    expect(FakeWebSocket.instances).toHaveLength(2); // attempt 2 waits 2s, not 1s
    vi.advanceTimersByTime(1300);
    expect(FakeWebSocket.instances).toHaveLength(3);
  });

  it("never reconnects after an intentional disconnect", () => {
    const { socket, statuses } = makeSocket();
    const ws = FakeWebSocket.last;
    ws.open();
    socket.disconnect();
    expect(statuses.at(-1)).toBe("disconnected");
    expect(ws.closed).toBe(true);
    vi.advanceTimersByTime(60000);
    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  it("stops reconnecting while offline and reconnects on the online event", () => {
    let online = true;
    Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => online });

    const { statuses } = makeSocket();
    const first = FakeWebSocket.last;
    first.open();

    online = false;
    window.dispatchEvent(new Event("offline"));
    expect(statuses.at(-1)).toBe("offline");
    expect(first.closed).toBe(true);
    vi.advanceTimersByTime(60000);
    expect(FakeWebSocket.instances).toHaveLength(1);

    online = true;
    window.dispatchEvent(new Event("online"));
    expect(FakeWebSocket.instances).toHaveLength(2);
    expect(statuses.at(-1)).toBe("connecting");

    Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => true });
  });

  it("sends a ping message while connected", () => {
    makeSocket();
    const ws = FakeWebSocket.last;
    ws.open();
    vi.advanceTimersByTime(25000);
    expect(ws.sent.map((raw) => JSON.parse(raw))).toContainEqual({ type: "ping" });
  });

  it("replaces an existing connection when connect is called again", () => {
    const { socket } = makeSocket();
    const first = FakeWebSocket.last;
    first.open();
    socket.connect({ matchId: "demo", since: 1, onMessage: () => {}, onStatus: () => {} });
    expect(FakeWebSocket.instances).toHaveLength(2);
    expect(first.closed).toBe(true);
    vi.advanceTimersByTime(60000);
    expect(FakeWebSocket.instances).toHaveLength(2);
  });
});
