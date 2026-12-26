import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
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
import {
  setIdolIds,
  resetIdolStore,
} from "../modules/idols/state/idolStore.js";
import { resetNotificationEvents } from "../modules/notifications/state/notificationEvents.js";
import { resetPreferencesStore } from "../modules/notifications/state/notificationPreferencesStore.js";

const ROSTER = [
  { id: "virat-kohli-t0", name: "Virat Kohli", team: "Chennai Challengers", role: "Batter", playingStatus: "playing" },
  { id: "rohit-sharma-t0", name: "Rohit Sharma", team: "Chennai Challengers", role: "Batter", playingStatus: "playing" },
  { id: "arjun-rao-t0", name: "Arjun Rao", team: "Chennai Challengers", role: "Batter", playingStatus: "playing" },
  { id: "manoj-pillai-t0", name: "Manoj Pillai", team: "Chennai Challengers", role: "Bowler", playingStatus: "playing" },
];

function parseUrl(url) {
  const [path, query = ""] = url.split("?");
  return { path, params: new URLSearchParams(query) };
}

function setupIdols({ initialIds = [] } = {}) {
  const state = {
    selected: [...initialIds],
    puts: [],
  };
  const balls = [ballData(1, { runs: 0 })];
  const mock = mockFetch(async ({ url, method, body }) => {
    const { path } = parseUrl(url);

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
        playerIds: state.selected,
        players: ROSTER.filter((player) => state.selected.includes(player.id)),
      };
    }
    if (path === "/api/matches/demo/idols" && method === "PUT") {
      const ids = Array.isArray(body?.playerIds) ? body.playerIds : [];
      state.puts.push(ids);
      state.selected = ids;
      return {
        matchId: "demo",
        playerIds: ids,
        players: ROSTER.filter((player) => ids.includes(player.id)),
      };
    }
    if (path === "/api/notifications/preferences" && method === "GET") {
      return { preferences: { inApp: true, browser: false, celebrations: true } };
    }
    if (path === "/api/notifications" && method === "GET") {
      return { notifications: [], unreadCount: 0 };
    }
    return { status: 404, body: { error: "Route not found" } };
  });

  return { ...mock, state, balls };
}

async function openIdols() {
  renderApp(["/matches/demo"]);
  return screen.findByRole("heading", { name: "Choose your favourite players" });
}

describe("My Cricket Idols panel", () => {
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

  it("shows roster cards and selects, deselects and saves players", async () => {
    seedSession(FAN);
    const { state } = setupIdols();
    await openIdols();

    const virat = await screen.findByRole("button", { name: /Virat Kohli/ });
    expect(virat).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("0 / 3 selected")).toBeInTheDocument();

    fireEvent.click(virat);
    expect(screen.getByRole("button", { name: /Virat Kohli/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("1 / 3 selected")).toBeInTheDocument();

    const save = screen.getByRole("button", { name: "Save idols" });
    fireEvent.click(save);
    await waitFor(() => expect(state.puts).toHaveLength(1));
    expect(state.puts[0]).toEqual(["virat-kohli-t0"]);
    expect(await screen.findByText(/Your cricket idols are saved/)).toBeInTheDocument();

    // Deselect and save again.
    fireEvent.click(screen.getByRole("button", { name: /Virat Kohli/ }));
    expect(screen.getByRole("button", { name: /Virat Kohli/ })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("0 / 3 selected")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save idols" }));
    await waitFor(() => expect(state.puts).toHaveLength(2));
    expect(state.puts[1]).toEqual([]);
  });

  it("replaces a selected player and saves the new selection", async () => {
    seedSession(FAN);
    const { state } = setupIdols({ initialIds: ["virat-kohli-t0"] });
    await openIdols();

    expect(await screen.findByRole("button", { name: /Virat Kohli/ })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: /Virat Kohli/ }));
    fireEvent.click(screen.getByRole("button", { name: /Rohit Sharma/ }));
    expect(screen.getByRole("button", { name: /Rohit Sharma/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("1 / 3 selected")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save idols" }));
    await waitFor(() => expect(state.puts).toHaveLength(1));
    expect(state.puts[0]).toEqual(["rohit-sharma-t0"]);
    expect(state.selected).toEqual(["rohit-sharma-t0"]);
  });

  it("keeps saved selections after remount and reload", async () => {
    seedSession(FAN);
    setupIdols();
    const view = renderApp(["/matches/demo"]);
    await screen.findByRole("heading", { name: "Choose your favourite players" });

    fireEvent.click(await screen.findByRole("button", { name: /Rohit Sharma/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save idols" }));
    await screen.findByText(/Your cricket idols are saved/);

    view.unmount();
    FakeWebSocket.reset();
    renderApp(["/matches/demo"]);
    expect(await screen.findByRole("button", { name: /Rohit Sharma/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: /Virat Kohli/ })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("enforces the maximum of three players and prevents duplicates", async () => {
    seedSession(FAN);
    const { state } = setupIdols({
      initialIds: ["rohit-sharma-t0", "arjun-rao-t0", "manoj-pillai-t0"],
    });
    await openIdols();
    expect(await screen.findByText("3 / 3 selected")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Virat Kohli/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("at most 3 players");
    expect(screen.getByText("3 / 3 selected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Virat Kohli/ })).toHaveAttribute("aria-pressed", "false");
    expect(state.puts).toHaveLength(0);

    // Remove one, then add Virat: the saved list has no duplicates.
    fireEvent.click(screen.getByRole("button", { name: /Manoj Pillai/ }));
    fireEvent.click(screen.getByRole("button", { name: /Virat Kohli/ }));
    expect(screen.getByText("3 / 3 selected")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save idols" }));
    await waitFor(() => expect(state.puts).toHaveLength(1));
    expect(state.puts[0]).toHaveLength(3);
    expect(new Set(state.puts[0]).size).toBe(3);
    expect(state.puts[0]).toContain("virat-kohli-t0");
    expect(state.puts[0]).not.toContain("manoj-pillai-t0");
  });

  it("filters real-time alerts by the latest saved favourite player", async () => {
    seedSession(FAN);
    const { state } = setupIdols({ initialIds: ["virat-kohli-t0"] });
    await openIdols();
    await setIdolIds(FAN.id, "demo", ["virat-kohli-t0"]);

    // Replace Virat with Rohit.
    fireEvent.click(await screen.findByRole("button", { name: /Virat Kohli/ }));
    fireEvent.click(screen.getByRole("button", { name: /Rohit Sharma/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save idols" }));
    await waitFor(() => expect(state.puts).toHaveLength(1));
    expect(state.puts[0]).toEqual(["rohit-sharma-t0"]);

    await waitFor(() => expect(FakeWebSocket.instances.length).toBeGreaterThan(0));
    const socket = FakeWebSocket.last;
    socket.open();

    // Old favourite event must be ignored.
    socket.receive({
      type: "notification",
      matchId: "demo",
      playerId: "virat-kohli-t0",
      eventType: "six",
      seq: 2,
      timestamp: new Date().toISOString(),
      message: "Old idol six",
      notificationId: "old-idol-six",
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByText("Old idol six")).not.toBeInTheDocument();
    expect(document.querySelector(".celebration")).toBeNull();

    // New favourite event is shown in toast, history and celebration.
    socket.receive({
      type: "notification",
      matchId: "demo",
      playerId: "rohit-sharma-t0",
      eventType: "four",
      seq: 3,
      timestamp: new Date().toISOString(),
      message: "New idol four",
      notificationId: "new-idol-four",
    });
    expect((await screen.findAllByText("New idol four")).length).toBeGreaterThan(0);
    expect(document.querySelector('.celebration[data-event="four"]')).not.toBeNull();
  });
});
