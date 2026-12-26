import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import {
  renderApp,
  seedSession,
  mockFetch,
  FakeWebSocket,
  DEMO_MATCH,
  ADMIN,
} from "./helpers.jsx";
import {
  resetIdolStore,
} from "../modules/idols/state/idolStore.js";
import { resetNotificationEvents } from "../modules/notifications/state/notificationEvents.js";
import { resetPreferencesStore } from "../modules/notifications/state/notificationPreferencesStore.js";

const PLAYERS = [
  {
    id: "arjun-rao-t0",
    playerId: "arjun-rao-t0",
    name: "Arjun Rao",
    team: "Chennai Challengers",
    role: "Batter",
    playingStatus: "playing",
    imageUrl: "",
    active: true,
    availableForIdols: true,
  },
  {
    id: "manoj-pillai-t0",
    playerId: "manoj-pillai-t0",
    name: "Manoj Pillai",
    team: "Chennai Challengers",
    role: "Bowler",
    playingStatus: "playing",
    imageUrl: "",
    active: true,
    availableForIdols: true,
  },
];

function setupAdmin() {
  const state = {
    players: PLAYERS.map((player) => ({ ...player })),
    posts: [],
    patches: [],
    deletes: [],
    nextError: null,
  };
  const mock = mockFetch(async ({ url, method, body }) => {
    const [path] = url.split("?");
    if (path === "/api/auth/me") return { user: ADMIN };
    if (path === "/api/admin/matches") {
      return { matches: [{ ...DEMO_MATCH, simulatorRunning: true }] };
    }
    if (path === "/api/admin/dashboard") {
      return {
        generatedAt: new Date().toISOString(),
        lastUpdated: new Date().toISOString(),
        totalUsers: 4,
        totalMatches: 1,
        match: DEMO_MATCH,
        activeMatch: DEMO_MATCH,
        matchesList: [DEMO_MATCH],
        simulator: { running: true, lastSeq: 1, cycle: 1, innings: 1 },
        live: {
          cycle: 1,
          innings: 1,
          complete: false,
          batting: DEMO_MATCH.teams[0],
          bowling: DEMO_MATCH.teams[1],
          score: { runs: 0, wickets: 0, overs: "0.0" },
        },
        errors: [],
      };
    }
    if (path === "/api/admin/matches/demo/players" && method === "GET") {
      return { matchId: "demo", total: state.players.length, players: state.players };
    }
    if (path === "/api/admin/matches/demo/players" && method === "POST") {
      state.posts.push(body);
      if (state.nextError) {
        const error = state.nextError;
        state.nextError = null;
        return { status: error.status, body: { error: error.message } };
      }
      const created = {
        id: "virat-kohli-t0",
        playerId: body.playerId || "virat-kohli-t0",
        name: body.name,
        team: body.team,
        role: body.role,
        playingStatus: body.playingStatus,
        imageUrl: body.imageUrl || "",
        active: body.active !== false,
        availableForIdols: body.active !== false && body.playingStatus !== "not_playing",
      };
      state.players.push(created);
      return { status: 201, message: "Player added to the match roster.", player: created };
    }
    const editMatch = path.match(/^\/api\/admin\/matches\/demo\/players\/(.+)$/);
    if (editMatch && method === "PATCH") {
      const playerId = decodeURIComponent(editMatch[1]);
      state.patches.push({ playerId, body });
      const index = state.players.findIndex((player) => player.playerId === playerId);
      state.players[index] = {
        ...state.players[index],
        ...body,
        availableForIdols:
          (body.active ?? state.players[index].active) !== false &&
          (body.playingStatus ?? state.players[index].playingStatus) !== "not_playing",
      };
      return { message: "Player details updated.", player: state.players[index] };
    }
    if (editMatch && method === "DELETE") {
      const playerId = decodeURIComponent(editMatch[1]);
      state.deletes.push(playerId);
      const index = state.players.findIndex((player) => player.playerId === playerId);
      state.players[index] = {
        ...state.players[index],
        active: false,
        availableForIdols: false,
      };
      return {
        removed: true,
        message: "Player removed from the match roster. Historical records and notifications are preserved.",
        player: state.players[index],
      };
    }
    return { status: 404, body: { error: "Route not found" } };
  });
  return { ...mock, state };
}

async function openAdminPlayers() {
  seedSession(ADMIN);
  renderApp(["/admin"]);
  await screen.findByRole("heading", { name: "Match Player Management" });
  await screen.findByText("Arjun Rao");
  return screen.getByRole("heading", { name: "Match Player Management" }).closest("section");
}

describe("Admin Match Player Management", () => {
  beforeEach(() => {
    FakeWebSocket.reset();
    vi.stubGlobal("WebSocket", FakeWebSocket);
    resetIdolStore();
    resetNotificationEvents();
    resetPreferencesStore();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetIdolStore();
    resetNotificationEvents();
    resetPreferencesStore();
  });

  it("lists match players, shows availability and searches by name", async () => {
    setupAdmin();
    const section = await openAdminPlayers();

    expect(within(section).getByText("Arjun Rao")).toBeInTheDocument();
    expect(within(section).getByText("Manoj Pillai")).toBeInTheDocument();
    expect(within(section).getAllByText("Active")).toHaveLength(2);
    expect(within(section).getAllByText("Available for idols")).toHaveLength(2);
    expect(within(section).getByText(/Showing 2 of 2 players/)).toBeInTheDocument();

    const search = within(section).getByRole("searchbox", { name: "Search players" });
    fireEvent.change(search, { target: { value: "Manoj" } });
    expect(within(section).getByText("Manoj Pillai")).toBeInTheDocument();
    expect(within(section).queryByText("Arjun Rao")).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: "nobody" } });
    expect(within(section).getByText("No players found")).toBeInTheDocument();
  });

  it("adds a player through the form and shows a server validation error", async () => {
    const { state } = setupAdmin();
    const section = await openAdminPlayers();

    fireEvent.click(within(section).getByRole("button", { name: "Add new player" }));
    const form = within(section).getByRole("form", { name: "Add player" });

    fireEvent.change(within(form).getByLabelText("Player name"), {
      target: { value: "  Virat Kohli " },
    });
    fireEvent.change(within(form).getByLabelText("Team"), {
      target: { value: "Chennai Challengers" },
    });
    fireEvent.change(within(form).getByLabelText("Playing role"), {
      target: { value: "Batter" },
    });
    fireEvent.change(within(form).getByLabelText("Image URL (optional)"), {
      target: { value: "https://example.com/virat.png" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "Add player" }));

    expect(await within(section).findByText("Virat Kohli")).toBeInTheDocument();
    expect(within(section).getByText("Player added to the match roster.")).toBeInTheDocument();
    expect(state.posts).toHaveLength(1);
    expect(state.posts[0]).toMatchObject({
      name: "Virat Kohli",
      team: "Chennai Challengers",
      role: "Batter",
      imageUrl: "https://example.com/virat.png",
    });
    expect(within(section).queryByRole("form")).not.toBeInTheDocument();

    // Server errors keep the form open with the message.
    state.nextError = { status: 409, message: "This player is already in the match roster" };
    fireEvent.click(within(section).getByRole("button", { name: "Add new player" }));
    const errorForm = within(section).getByRole("form", { name: "Add player" });
    fireEvent.change(within(errorForm).getByLabelText("Player name"), {
      target: { value: "Arjun Rao" },
    });
    fireEvent.change(within(errorForm).getByLabelText("Team"), {
      target: { value: "Chennai Challengers" },
    });
    fireEvent.click(within(errorForm).getByRole("button", { name: "Add player" }));
    expect(
      await within(section).findByText("This player is already in the match roster"),
    ).toBeInTheDocument();
    expect(within(section).getByRole("form", { name: "Add player" })).toBeInTheDocument();
  });

  it("edits a player and keeps the stable player ID", async () => {
    const { state } = setupAdmin();
    const section = await openAdminPlayers();

    fireEvent.click(within(section).getByRole("button", { name: "Edit Arjun Rao" }));
    const form = within(section).getByRole("form", { name: "Edit Arjun Rao" });
    expect(within(form).getByText(/Player ID: arjun-rao-t0/)).toBeInTheDocument();

    fireEvent.change(within(form).getByLabelText("Player name"), {
      target: { value: "Arjun Rao Jr" },
    });
    fireEvent.change(within(form).getByLabelText("Playing role"), {
      target: { value: "All-rounder" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "Save changes" }));

    expect(await within(section).findByText("Arjun Rao Jr")).toBeInTheDocument();
    expect(within(section).getByText("Player details updated.")).toBeInTheDocument();
    expect(state.patches).toHaveLength(1);
    expect(state.patches[0].playerId).toBe("arjun-rao-t0");
    expect(state.patches[0].body).toMatchObject({
      name: "Arjun Rao Jr",
      role: "All-rounder",
    });
    expect(within(section).getByText("arjun-rao-t0")).toBeInTheDocument();
  });

  it("confirms before removing a player and marks the roster entry inactive", async () => {
    const { state } = setupAdmin();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    const section = await openAdminPlayers();

    fireEvent.click(within(section).getByRole("button", { name: "Remove Manoj Pillai" }));
    await waitFor(() => expect(state.deletes).toEqual(["manoj-pillai-t0"]));
    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining("Manoj Pillai"));
    expect(await within(section).findByText(/Historical records and notifications are preserved/)).toBeInTheDocument();

    const row = within(section).getByText("Manoj Pillai").closest("li");
    expect(within(row).getByText("Inactive")).toBeInTheDocument();
    expect(within(row).getByText("Not available for idols")).toBeInTheDocument();
    expect(within(row).queryByRole("button", { name: "Remove Manoj Pillai" })).not.toBeInTheDocument();

    // Cancelling the confirmation must not call the API.
    confirmSpy.mockReturnValue(false);
    fireEvent.click(within(section).getByRole("button", { name: "Remove Arjun Rao" }));
    expect(state.deletes).toEqual(["manoj-pillai-t0"]);
  });
});
