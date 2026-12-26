import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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
import { resetIdolStore } from "../modules/idols/state/idolStore.js";
import { resetNotificationEvents } from "../modules/notifications/state/notificationEvents.js";
import { resetPreferencesStore } from "../modules/notifications/state/notificationPreferencesStore.js";

const ROSTER = [
  { id: "virat-kohli-t0", name: "Virat Kohli", team: "Chennai Challengers", role: "Batter", playingStatus: "playing" },
  { id: "rohit-sharma-t0", name: "Rohit Sharma", team: "Chennai Challengers", role: "Batter", playingStatus: "playing" },
  { id: "manoj-pillai-t0", name: "Manoj Pillai", team: "Chennai Challengers", role: "Bowler", playingStatus: "playing" },
];

function performanceFor(id) {
  const timestamp = "2026-01-01T10:05:00.000Z";
  if (id === "virat-kohli-t0") {
    return {
      player: { ...ROSTER[0] },
      status: "Currently batting",
      battingStatus: "Currently batting",
      bowlingStatus: "Not bowling",
      batting: {
        runs: 78,
        ballsFaced: 52,
        fours: 8,
        sixes: 2,
        strikeRate: 150,
        milestone: "Half-century",
        dismissed: false,
        hasStats: true,
      },
      bowling: { overs: "0.0", legalBalls: 0, maidens: 0, runsConceded: 0, wickets: 0, economy: 0, hasStats: false },
      recentEvents: [
        {
          seq: 12,
          eventType: "six",
          label: "SIX!",
          message: "Virat Kohli hit a SIX!",
          timestamp,
        },
      ],
      latestUpdateAt: timestamp,
      hasStats: true,
      matchComplete: false,
    };
  }
  if (id === "manoj-pillai-t0") {
    return {
      player: { ...ROSTER[2] },
      status: "Currently bowling",
      battingStatus: "Yet to bat",
      bowlingStatus: "Currently bowling",
      batting: { runs: 0, ballsFaced: 0, fours: 0, sixes: 0, strikeRate: 0, milestone: null, dismissed: false, hasStats: false },
      bowling: {
        overs: "3.2",
        legalBalls: 20,
        maidens: 0,
        runsConceded: 18,
        wickets: 2,
        economy: 5.4,
        hasStats: true,
      },
      recentEvents: [
        {
          seq: 11,
          eventType: "bowler_wicket",
          label: "Wicket!",
          message: "Manoj Pillai took a WICKET!",
          timestamp,
        },
      ],
      latestUpdateAt: timestamp,
      hasStats: true,
      matchComplete: false,
    };
  }
  return {
    player: { ...ROSTER[1] },
    status: "Dismissed",
    battingStatus: "Dismissed",
    bowlingStatus: "Not bowling",
    batting: { runs: 42, ballsFaced: 31, fours: 4, sixes: 1, strikeRate: 135.48, milestone: null, dismissed: true, hasStats: true },
    bowling: { overs: "0.0", legalBalls: 0, maidens: 0, runsConceded: 0, wickets: 0, economy: 0, hasStats: false },
    recentEvents: [],
    latestUpdateAt: timestamp,
    hasStats: true,
    matchComplete: false,
  };
}

function setupPerformance({
  initialIds = ["virat-kohli-t0", "manoj-pillai-t0"],
  performanceError = null,
  emptyStats = false,
  notifications = [],
} = {}) {
  const state = {
    selected: [...initialIds],
    performanceRequests: [],
    puts: [],
    notifications: notifications.map((n) => ({ ...n })),
  };
  const balls = [ballData(1, { runs: 0 })];
  const mock = mockFetch(async ({ url, method, body }) => {
    const [path, query = ""] = url.split("?");
    const params = new URLSearchParams(query);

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
        counts: { "0-5": 1, "6-10": 1, "11+": 0 },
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
    if (path === "/api/matches/demo/chat" && method === "GET") return { messages: [] };
    if (path === "/api/matches/demo/idols" && method === "GET") {
      return {
        matchId: "demo",
        playerIds: state.selected,
        players: ROSTER.filter((player) => state.selected.includes(player.id)),
        unavailablePlayers: [],
      };
    }
    if (path === "/api/matches/demo/idols" && method === "PUT") {
      state.puts.push(body.playerIds);
      state.selected = body.playerIds;
      return {
        matchId: "demo",
        playerIds: state.selected,
        players: ROSTER.filter((player) => state.selected.includes(player.id)),
        unavailablePlayers: [],
      };
    }
    if (path === "/api/matches/demo/idols/performance" && method === "GET") {
      const ids = (params.get("playerIds") || "").split(",").filter(Boolean);
      state.performanceRequests.push(ids);
      if (performanceError) {
        return { status: 500, body: { error: performanceError } };
      }
      const players = ids.map(performanceFor).map((item) => {
        if (!emptyStats) return item;
        return {
          ...item,
          hasStats: false,
          batting: { ...item.batting, hasStats: false },
          bowling: { ...item.bowling, hasStats: false },
          recentEvents: [],
          status: "Awaiting start",
        };
      });
      return {
        matchId: "demo",
        generatedAt: "2026-01-01T10:05:00.000Z",
        cycle: 1,
        innings: 1,
        complete: false,
        lastSeq: 12,
        players,
      };
    }
    if (path === "/api/notifications/preferences" && method === "GET") {
      return { preferences: { inApp: true, browser: false, celebrations: true } };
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
    return { status: 404, body: { error: "Route not found" } };
  });

  return { ...mock, state, balls };
}

async function openMatch() {
  seedSession(FAN);
  renderApp(["/matches/demo"]);
  await screen.findByRole("heading", { name: "Choose your favourite players" });
}

describe("Individual idol performance dashboard", () => {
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

  it("renders independent batting and bowling cards with characters and statistics", async () => {
    setupPerformance();
    await openMatch();

    const viratCard = (
      await screen.findByRole("button", { name: "Open detailed performance for Virat Kohli" })
    ).closest("article");
    const manojCard = (
      await screen.findByRole("button", { name: "Open detailed performance for Manoj Pillai" })
    ).closest("article");

    expect(viratCard).toHaveAttribute("data-player-id", "virat-kohli-t0");
    expect(manojCard).toHaveAttribute("data-player-id", "manoj-pillai-t0");

    // Batting card.
    expect(viratCard.querySelector(".idol-card__status")).toHaveTextContent("Currently batting");
    expect(within(viratCard).getByLabelText("Virat Kohli batting statistics")).toBeInTheDocument();
    expect(within(viratCard).getByText("78")).toBeInTheDocument();
    expect(within(viratCard).getByText("52")).toBeInTheDocument();
    expect(within(viratCard).getByText("150.00")).toBeInTheDocument();
    expect(within(viratCard).getByText("Half-century")).toBeInTheDocument();
    expect(within(viratCard).queryByLabelText(/bowling statistics/)).not.toBeInTheDocument();

    // Bowling card.
    expect(manojCard.querySelector(".idol-card__status")).toHaveTextContent("Currently bowling");
    expect(within(manojCard).getByLabelText("Manoj Pillai bowling statistics")).toBeInTheDocument();
    expect(within(manojCard).getByText("3.2")).toBeInTheDocument();
    expect(within(manojCard).getByText("18")).toBeInTheDocument();
    expect(within(manojCard).getByText("2")).toBeInTheDocument();
    expect(within(manojCard).getByText("5.40")).toBeInTheDocument();
    expect(within(manojCard).queryByLabelText(/batting statistics/)).not.toBeInTheDocument();

    // Each card has its own correctly-typed character.
    const viratCharacter = within(viratCard).getByRole("img", {
      name: /Virat Kohli, Batter cricket character/,
    });
    const manojCharacter = within(manojCard).getByRole("img", {
      name: /Manoj Pillai, Bowler cricket character/,
    });
    expect(viratCharacter).toHaveAttribute("data-role", "Batter");
    expect(viratCharacter.querySelector(".idol-character__bat")).not.toBeNull();
    expect(manojCharacter).toHaveAttribute("data-role", "Bowler");
    expect(manojCharacter.querySelector(".idol-character__ball")).not.toBeNull();
  });

  it("updates the cards immediately after selection changes and animates a selected player", async () => {
    const { state } = setupPerformance({ initialIds: ["virat-kohli-t0"] });
    await openMatch();

    await screen.findByRole("button", { name: "Open detailed performance for Virat Kohli" });
    expect(
      screen.queryByRole("button", { name: "Open detailed performance for Rohit Sharma" }),
    ).not.toBeInTheDocument();

    // Select Rohit (only the selection button exists before selection).
    fireEvent.click(document.querySelector('[data-idol-player-id="rohit-sharma-t0"]'));
    expect(
      await screen.findByRole("button", { name: "Open detailed performance for Rohit Sharma" }),
    ).toBeInTheDocument();
    const rohitCard = screen
      .getByRole("button", { name: "Open detailed performance for Rohit Sharma" })
      .closest("article");
    expect(within(rohitCard).getByText("135.48")).toBeInTheDocument();
    expect(state.performanceRequests.at(-1)).toEqual(["virat-kohli-t0", "rohit-sharma-t0"]);

    // Replace Virat with Manoj: the removed card gets a goodbye animation.
    fireEvent.click(document.querySelector('[data-idol-player-id="virat-kohli-t0"]'));
    await waitFor(() =>
      expect(
        document.querySelector(
          '.idol-card.is-leaving[data-player-id="virat-kohli-t0"] .idol-character[data-animation="goodbye"]',
        ),
      ).not.toBeNull(),
    );
    fireEvent.click(document.querySelector('[data-idol-player-id="manoj-pillai-t0"]'));
    expect(
      await screen.findByRole("button", { name: "Open detailed performance for Manoj Pillai" }),
    ).toBeInTheDocument();
    expect(state.puts).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Save idols" }));
    await waitFor(() => expect(state.puts).toEqual([["rohit-sharma-t0", "manoj-pillai-t0"]]));
  });

  it("opens the detailed performance view with recent events and player notifications", async () => {
    setupPerformance({
      notifications: [
        {
          id: "notif-virat",
          notificationId: "demo:12:virat-kohli-t0:six",
          matchId: "demo",
          playerId: "virat-kohli-t0",
          playerName: "Virat Kohli",
          playerRole: "Batter",
          playerTeam: "Chennai Challengers",
          eventType: "six",
          title: "SIX!",
          seq: 12,
          timestamp: "2026-01-01T10:05:00.000Z",
          message: "Virat Kohli hit a SIX!",
          read: false,
        },
      ],
    });
    await openMatch();

    fireEvent.click(
      await screen.findByRole("button", { name: "Open detailed performance for Virat Kohli" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Virat Kohli" });
    expect(within(dialog).getByText("Virat Kohli").textContent).toBe("Virat Kohli");
    const recentSection = within(dialog).getByRole("region", { name: "Recent events" });
    expect(within(recentSection).getByText("SIX!")).toBeInTheDocument();
    expect(within(recentSection).getByText("Virat Kohli hit a SIX!")).toBeInTheDocument();
    expect(within(dialog).getByText("Strike rate")).toBeInTheDocument();
    expect(within(dialog).getByText("150.00")).toBeInTheDocument();
    const notificationSection = within(dialog).getByRole("region", {
      name: "Player notifications",
    });
    expect(
      await within(notificationSection).findByText("Virat Kohli hit a SIX!"),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(/Manoj Pillai/)).not.toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("reacts to actual idol events with the correct character and ignores duplicate events", async () => {
    const { state } = setupPerformance();
    await openMatch();

    const card = (
      await screen.findByRole("button", { name: "Open detailed performance for Virat Kohli" })
    ).closest("article");
    expect(card.querySelector(".idol-character")).not.toHaveAttribute("data-animation");

    await waitFor(() => expect(FakeWebSocket.instances.length).toBeGreaterThan(0));
    const socket = FakeWebSocket.last;
    socket.open();
    // Let the reconnect reconciliation fetch settle before the live event arrives.
    await new Promise((resolve) => setTimeout(resolve, 60));

    const event = {
      type: "notification",
      matchId: "demo",
      playerId: "virat-kohli-t0",
      playerName: "Virat Kohli",
      playerRole: "Batter",
      playerTeam: "Chennai Challengers",
      eventType: "six",
      title: "SIX!",
      seq: 12,
      timestamp: new Date().toISOString(),
      message: "Virat Kohli hit a SIX!",
      notificationId: "demo:12:virat-kohli-t0:six",
    };
    socket.receive(event);

    await waitFor(() =>
      expect(card.querySelector(".idol-character")).toHaveAttribute("data-animation", "six"),
    );
    await waitFor(() => expect(document.querySelector(".notification-toast")).not.toBeNull());
    const toastNode = document.querySelector(".notification-toast");
    expect(toastNode.querySelector(".animated-notification .idol-character")).toHaveAttribute(
      "data-animation",
      "six",
    );
    expect(within(toastNode).getByText("Virat Kohli hit a SIX!")).toBeInTheDocument();
    expect(within(toastNode).getByText("Virat Kohli")).toBeInTheDocument();

    const celebration = document.querySelector('.celebration[data-event="six"]');
    expect(celebration).not.toBeNull();
    expect(celebration.querySelector(".idol-character")).toHaveAttribute("data-animation", "six");
    expect(within(celebration).getByText("Virat Kohli hit a SIX!")).toBeInTheDocument();

    // History and the bell both update with the idol's name.
    await waitFor(() => {
      expect(document.body.textContent).toContain("Virat Kohli · six");
    });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Notifications, 1 unread" }),
      ).toBeInTheDocument();
    });

    // Same event id on reconnect must not replay a celebration or toast.
    socket.receive(event);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(document.querySelectorAll('.celebration[data-event="six"]')).toHaveLength(1);
    expect(document.querySelectorAll(".notification-toast")).toHaveLength(1);
    expect(state.notifications).toHaveLength(0);

    // A wicket for the bowler idol gets the bowler character and wicket reaction.
    socket.receive({
      type: "notification",
      matchId: "demo",
      playerId: "manoj-pillai-t0",
      playerName: "Manoj Pillai",
      playerRole: "Bowler",
      playerTeam: "Chennai Challengers",
      eventType: "bowler_wicket",
      title: "WICKET!",
      seq: 13,
      timestamp: new Date().toISOString(),
      message: "Manoj Pillai took a WICKET!",
      notificationId: "demo:13:manoj-pillai-t0:bowler_wicket",
    });

    await waitFor(() => {
      const manojCard = document
        .querySelector('[data-player-id="manoj-pillai-t0"].idol-card');
      expect(manojCard?.querySelector(".idol-character")).toHaveAttribute(
        "data-animation",
        "bowler_wicket",
      );
    });
    // The first toast is still visible, so the wicket notification waits in the queue.
    expect(document.querySelector(".notification-toast")).toHaveAttribute("data-event", "six");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    await waitFor(() => {
      const animated = document.querySelector(
        '.notification-toast[data-event="bowler_wicket"] .animated-notification .idol-character',
      );
      expect(animated).not.toBeNull();
      expect(animated).toHaveAttribute("data-role", "Bowler");
    });
    // The batter card does not show the bowler reaction.
    expect(card.querySelector(".idol-character")).not.toHaveAttribute(
      "data-animation",
      "bowler_wicket",
    );
  });

  it("supports tapping the character for an interaction animation", async () => {
    setupPerformance();
    await openMatch();

    const card = (
      await screen.findByRole("button", { name: "Open detailed performance for Virat Kohli" })
    ).closest("article");
    fireEvent.click(within(card).getByRole("button", { name: "Play with Virat Kohli character" }));
    expect(card.querySelector(".idol-character")).toHaveAttribute("data-animation", "wave");
    // Interaction never changes match data.
    expect(within(card).getByText("78")).toBeInTheDocument();
  });

  it("renders loading, empty-statistics and error states safely", async () => {
    // Empty statistics card state.
    setupPerformance({ emptyStats: true });
    await openMatch();
    const card = (
      await screen.findByRole("button", { name: "Open detailed performance for Virat Kohli" })
    ).closest("article");
    expect(
      within(card).getByText(/No live statistics yet for this match/),
    ).toBeInTheDocument();
    expect(card.querySelector(".idol-character")).not.toBeNull();
  });

  it("shows a retryable error state when performance loading fails", async () => {
    setupPerformance({ performanceError: "Performance service unavailable" });
    await openMatch();
    expect(await screen.findByText("Performance service unavailable")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    // Selection UI keeps working even when performance loading fails.
    expect(document.querySelector('[data-idol-player-id="virat-kohli-t0"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("ships responsive and reduced-motion rules for the idol dashboard and characters", () => {
    const globalCss = readFileSync(resolve(process.cwd(), "src/styles/global.css"), "utf8");
    const responsiveCss = readFileSync(resolve(process.cwd(), "src/styles/responsive.css"), "utf8");
    const combined = `${globalCss}\n${responsiveCss}`;
    expect(combined).toMatch(/@media\s*\(max-width:\s*640px\)/);
    expect(combined).toMatch(/\.idols__cards[\s\S]*grid-template-columns:\s*1fr/);
    expect(combined).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    expect(combined).toMatch(/\.idol-character[\s\S]*animation:\s*none\s*!important/);
    expect(combined).toMatch(/\.admin-player-form__grid[\s\S]*grid-template-columns:\s*1fr/);
  });
});
