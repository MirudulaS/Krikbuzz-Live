import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AuthProvider, useAuth } from "../modules/auth/context/AuthContext.jsx";
import CelebrationOverlay, {
  CELEBRATION_EVENTS,
} from "../modules/notifications/components/CelebrationOverlay.jsx";
import { emitFeatureEvent } from "../modules/live-engine/services/featureEvents.js";
import {
  resetIdolStore,
  setIdolIds,
} from "../modules/idols/state/idolStore.js";
import {
  resetNotificationEvents,
} from "../modules/notifications/state/notificationEvents.js";
import {
  resetPreferencesStore,
  setPreferences,
} from "../modules/notifications/state/notificationPreferencesStore.js";
import {
  renderApp,
  seedSession,
  mockFetch,
  FakeWebSocket,
  ballData,
  liveFromBalls,
  DEMO_MATCH,
  FAN,
} from "./helpers.jsx";

const NOTIFICATION_ID = "507f1f77bcf86cd799439099";
const ROSTER = [
  { id: "arjun-rao-t0", name: "Arjun Rao", team: "Chennai Challengers", role: "Batter", playingStatus: "playing" },
  { id: "rohit-sharma-t0", name: "Rohit Sharma", team: "Chennai Challengers", role: "Batter", playingStatus: "playing" },
];

const originalMatchMedia = window.matchMedia;

function parseUrl(url) {
  const [path, query = ""] = url.split("?");
  return { path, params: new URLSearchParams(query) };
}

function setupNotifications({ initial = [], preferences = { inApp: true, browser: false, celebrations: true }, idols = ["arjun-rao-t0"] } = {}) {
  const state = {
    notifications: initial.map((item) => ({ ...item })),
    preferences: { ...preferences },
    patches: [],
    prefPatches: [],
    idols: [...idols],
  };
  const balls = [ballData(1, { runs: 0 })];
  const mock = mockFetch(async ({ url, method, body }) => {
    const { path, params } = parseUrl(url);

    if (path === "/api/auth/me" && method === "GET") return { user: FAN };
    if (path === "/api/matches/demo" && method === "GET") {
      return { match: DEMO_MATCH, live: liveFromBalls(balls) };
    }
    if (path === "/api/matches/demo/simulate") return { running: false };
    if (path === "/api/matches/demo/balls") return { balls };
    if (path === "/api/matches/demo/predictions" && method === "GET") {
      return {
        open: { cycle: 1, innings: 1, over: 1 },
        buckets: ["0-5", "6-10", "11+"],
        counts: { "0-5": 1, "6-10": 2, "11+": 0 },
      };
    }
    if (path === "/api/matches/demo/predictions/me") return { predictions: [] };
    if (path === "/api/matches/demo/leaderboard" && method === "GET") {
      return { leaderboard: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } };
    }
    if (path === "/api/matches/demo/leaderboard/me") return { entry: null };
    if (path === "/api/matches/demo/players" && method === "GET") {
      return { matchId: "demo", players: ROSTER };
    }
    if (path === "/api/matches/demo/chat" && method === "GET") {
      return { messages: [] };
    }
    if (path === "/api/matches/demo/idols" && method === "GET") {
      return {
        matchId: "demo",
        playerIds: state.idols,
        players: ROSTER.filter((player) => state.idols.includes(player.id)),
      };
    }
    if (path === "/api/notifications/preferences" && method === "GET") {
      return { preferences: state.preferences };
    }
    if (path === "/api/notifications/preferences" && method === "PATCH") {
      state.prefPatches.push(body);
      state.preferences = { ...state.preferences, ...body };
      return { preferences: state.preferences };
    }
    if (path === "/api/notifications" && method === "GET") {
      const scope = params.get("matchId");
      const rows = scope
        ? state.notifications.filter((n) => n.matchId === scope)
        : state.notifications;
      return {
        notifications: rows,
        unreadCount: rows.filter((n) => !n.read).length,
      };
    }
    const readMatch = path.match(/^\/api\/notifications\/(.+)\/read$/);
    if (readMatch && method === "PATCH") {
      const id = decodeURIComponent(readMatch[1]);
      state.patches.push(id);
      for (const item of state.notifications) {
        if (item.id === id || item.notificationId === id) item.read = true;
      }
      return { read: true };
    }
    return { status: 404, body: { error: "Route not found" } };
  });

  return { ...mock, state, balls };
}

function unreadNotification(overrides = {}) {
  return {
    id: NOTIFICATION_ID,
    notificationId: "demo:1:arjun-rao-t0:four",
    matchId: "demo",
    playerId: "arjun-rao-t0",
    eventType: "four",
    seq: 1,
    timestamp: "2026-01-01T00:00:00.000Z",
    message: "Arjun hits four",
    read: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("Notification bell, history and preferences", () => {
  beforeEach(() => {
    FakeWebSocket.reset();
    vi.stubGlobal("WebSocket", FakeWebSocket);
    resetIdolStore();
    resetNotificationEvents();
    resetPreferencesStore();
    Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => true });
  });

  afterEach(() => {
    resetIdolStore();
    resetNotificationEvents();
    resetPreferencesStore();
  });

  it("loads history, opens the bell panel and marks read in both places", async () => {
    seedSession(FAN);
    const { state } = setupNotifications({ initial: [unreadNotification()] });
    renderApp(["/matches/demo"]);

    expect(await screen.findByText("Arjun hits four")).toBeInTheDocument();
    const bell = await screen.findByRole("button", { name: "Notifications, 1 unread" });
    fireEvent.click(bell);
    expect(await screen.findByRole("region", { name: "Recent notifications" })).toBeInTheDocument();
    expect(screen.getAllByText("Arjun hits four").length).toBeGreaterThanOrEqual(1);

    const history = screen.getByRole("heading", { name: "Notification history" }).closest("section");
    fireEvent.click(within(history).getByRole("button", { name: "Mark read" }));

    await waitFor(() => expect(state.patches).toContain(NOTIFICATION_ID));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Notifications, 0 unread" })).toBeInTheDocument(),
    );
    expect(within(history).getByText("Read")).toBeInTheDocument();
  });

  it("asks for browser notification permission only when the user enables it", async () => {
    seedSession(FAN);
    const requestPermission = vi.fn().mockResolvedValue("granted");
    class MockNotification {
      static permission = "default";
      static requestPermission = requestPermission;
    }
    vi.stubGlobal("Notification", MockNotification);
    Object.defineProperty(window, "Notification", {
      configurable: true,
      writable: true,
      value: MockNotification,
    });

    const { state } = setupNotifications();
    renderApp(["/matches/demo"]);
    await screen.findByRole("heading", { name: "Notification history" });

    expect(requestPermission).not.toHaveBeenCalled();
    const browserToggle = screen.getByRole("checkbox", { name: "Browser notifications" });
    expect(browserToggle).not.toBeChecked();

    fireEvent.click(browserToggle);
    await waitFor(() => expect(requestPermission).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(state.prefPatches.some((patch) => patch.browser === true)).toBe(true),
    );
    expect(browserToggle).toBeChecked();

    fireEvent.click(browserToggle);
    await waitFor(() =>
      expect(state.prefPatches.some((patch) => patch.browser === false)).toBe(true),
    );
    expect(requestPermission).toHaveBeenCalledTimes(1);
  });

  it("recovers missed notifications after reconnect without duplicates", async () => {
    seedSession(FAN);
    const first = unreadNotification();
    const { state } = setupNotifications({ initial: [first] });
    renderApp(["/matches/demo"]);
    await screen.findByText("Arjun hits four");

    await waitFor(() => expect(FakeWebSocket.instances.length).toBeGreaterThan(0));
    const socket = FakeWebSocket.last;
    socket.open();

    const missed = unreadNotification({
      id: "507f1f77bcf86cd799439098",
      notificationId: "demo:2:arjun-rao-t0:six",
      eventType: "six",
      seq: 2,
      message: "Missed six alert",
    });
    state.notifications = [missed, ...state.notifications];

    // Go offline and back online: the managed socket reconnects.
    Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => false });
    window.dispatchEvent(new Event("offline"));
    await waitFor(() => expect(socket.closed).toBe(true));

    Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => true });
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(FakeWebSocket.instances.length).toBeGreaterThan(1));
    FakeWebSocket.last.open();

    expect(await screen.findByText("Missed six alert")).toBeInTheDocument();

    // A duplicate real-time event for the same notificationId is ignored.
    FakeWebSocket.last.receive({
      type: "notification",
      matchId: "demo",
      playerId: "arjun-rao-t0",
      eventType: "six",
      seq: 2,
      timestamp: missed.timestamp,
      message: missed.message,
      notificationId: missed.notificationId,
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.getAllByText("Missed six alert")).toHaveLength(1);
  });
});

function ProbeUser() {
  const { user } = useAuth();
  return <span data-testid="probe-user">{user?.id ?? "none"}</span>;
}

let eventCounter = 0;
function makeEvent(overrides = {}) {
  eventCounter += 1;
  return {
    type: "notification",
    matchId: "demo",
    playerId: "arjun-rao-t0",
    eventType: "six",
    seq: eventCounter,
    timestamp: new Date().toISOString(),
    message: "Your favourite player smashed a SIX!",
    notificationId: `celebration-${eventCounter}`,
    ...overrides,
  };
}

async function setupOverlay({ preferences, reducedMotion = false } = {}) {
  resetIdolStore();
  resetNotificationEvents();
  resetPreferencesStore();
  setIdolIds(FAN.id, "demo", ["arjun-rao-t0"]);
  setPreferences(FAN.id, preferences ?? { inApp: true, browser: false, celebrations: true });

  if (reducedMotion) {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: vi.fn(() => ({
        matches: true,
        addEventListener() {},
        removeEventListener() {},
        addListener() {},
        removeListener() {},
      })),
    });
  } else if (originalMatchMedia) {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: originalMatchMedia,
    });
  }

  mockFetch(async ({ url }) => {
    if (url === "/api/auth/me") return { user: FAN };
    if (url.startsWith("/api/notifications/preferences")) {
      return { preferences: preferences ?? { inApp: true, browser: false, celebrations: true } };
    }
    if (url.startsWith("/api/notifications")) return { notifications: [], unreadCount: 0 };
    return { status: 404, body: {} };
  });
  seedSession(FAN);
  const view = render(
    <AuthProvider>
      <ProbeUser />
      <CelebrationOverlay />
    </AuthProvider>,
  );
  await waitFor(() => expect(screen.getByTestId("probe-user")).toHaveTextContent(FAN.id));
  // Let the notification subscription effect run before tests emit events.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return view;
}

async function emit(overrides) {
  await act(async () => {
    emitFeatureEvent(makeEvent(overrides));
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("Celebration animations", () => {
  beforeEach(() => {
    FakeWebSocket.reset();
    vi.stubGlobal("WebSocket", FakeWebSocket);
  });

  afterEach(() => {
    resetIdolStore();
    resetNotificationEvents();
    resetPreferencesStore();
    if (originalMatchMedia) {
      Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: originalMatchMedia,
      });
    } else {
      delete window.matchMedia;
    }
  });

  const CASES = [
    ["enters_batting", "In to bat"],
    ["starts_bowling", "Into the attack"],
    ["four", "FOUR!"],
    ["six", "SIX!"],
    ["fifty", "Fifty!"],
    ["hundred", "Century!"],
    ["dismissed", "Out"],
    ["bowler_wicket", "Wicket!"],
  ];

  it.each(CASES)("renders the correct visible motion for %s", async (eventType, label) => {
    await setupOverlay();
    await emit({ eventType, message: `message-${eventType}` });

    expect(await screen.findByText(label)).toBeInTheDocument();
    const celebration = document.querySelector(".celebration");
    expect(celebration).not.toBeNull();
    expect(celebration).toHaveAttribute("data-event", eventType);
    const fx = celebration.querySelector(".celebration__fx");
    expect(fx).not.toBeNull();
    expect(fx.querySelector(".celebration__ring")).not.toBeNull();
    expect(fx.querySelector(".celebration__ring")).toHaveClass("celebration__ring");
    const character = celebration.querySelector(".idol-character");
    expect(character).not.toBeNull();
    expect(character).toHaveAttribute("data-animation", eventType);
    expect(character).toHaveAttribute("role", "img");
  });

  it("makes six stronger than four and century stronger than other events", async () => {
    const first = await setupOverlay();
    await emit({ eventType: "four" });
    await screen.findByText("FOUR!");
    const four = document.querySelector('.celebration[data-event="four"]');
    expect(four.querySelectorAll(".celebration__particle")).toHaveLength(
      CELEBRATION_EVENTS.four.particles,
    );
    expect(four.querySelectorAll(".celebration__ring")).toHaveLength(1);
    const fourParticles = four.querySelectorAll(".celebration__particle").length;
    first.unmount();

    const second = await setupOverlay();
    await emit({ eventType: "six" });
    await screen.findByText("SIX!");
    const six = document.querySelector('.celebration[data-event="six"]');
    expect(six.querySelectorAll(".celebration__particle").length).toBeGreaterThan(fourParticles);
    expect(six.querySelectorAll(".celebration__ring")).toHaveLength(2);
    const sixParticles = six.querySelectorAll(".celebration__particle").length;
    second.unmount();

    await setupOverlay();
    await emit({ eventType: "hundred" });
    await screen.findByText("Century!");
    const hundred = document.querySelector('.celebration[data-event="hundred"]');
    expect(hundred.querySelectorAll(".celebration__particle").length).toBeGreaterThan(sixParticles);
    expect(hundred.querySelectorAll(".celebration__ring")).toHaveLength(3);
    expect(hundred.querySelector(".celebration__crown")).not.toBeNull();
  });

  it("dismisses after its duration and shows queued events one at a time", async () => {
    await setupOverlay();
    vi.useFakeTimers();

    await act(async () => {
      emitFeatureEvent(makeEvent({ eventType: "four", message: "first event" }));
      emitFeatureEvent(makeEvent({ eventType: "six", message: "second event" }));
      emitFeatureEvent(makeEvent({ eventType: "fifty", message: "third event" }));
      await vi.advanceTimersByTimeAsync(0);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(document.querySelectorAll(".celebration")).toHaveLength(1);
    expect(screen.getByText("FOUR!")).toBeInTheDocument();
    expect(screen.queryByText("SIX!")).not.toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(CELEBRATION_EVENTS.four.duration + 10);
    });
    expect(document.querySelectorAll(".celebration")).toHaveLength(1);
    expect(screen.getByText("SIX!")).toBeInTheDocument();
    expect(screen.queryByText("FOUR!")).not.toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(CELEBRATION_EVENTS.six.duration + 10);
    });
    expect(document.querySelectorAll(".celebration")).toHaveLength(1);
    expect(screen.getByText("Fifty!")).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(CELEBRATION_EVENTS.fifty.duration + 10);
    });
    expect(document.querySelector(".celebration")).toBeNull();
  });

  it("respects prefers-reduced-motion", async () => {
    await setupOverlay({ reducedMotion: true });
    await emit({ eventType: "six" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.querySelector(".celebration")).toBeNull();
  });

  it("does not show celebrations when the user disables them", async () => {
    await setupOverlay({
      preferences: { inApp: true, browser: false, celebrations: false },
    });
    await emit({ eventType: "hundred" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.querySelector(".celebration")).toBeNull();
  });
});
