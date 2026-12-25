import { describe, it, expect, beforeEach, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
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
import { emitFeatureEvent } from "../modules/live-engine/services/featureEvents.js";
import { accuracyLabel } from "../modules/leaderboard/utils/leaderboard.js";

const TOP = { rank: 1, userId: "u1", name: "Asha", points: 50, correct: 4, total: 5, accuracy: 80 };
const SECOND = { rank: 2, userId: "u2", name: "Bilal", points: 30, correct: 3, total: 4, accuracy: 75 };
const THIRD = { rank: 3, userId: "u3", name: "Chitra", points: 20, correct: 2, total: 4, accuracy: 50 };
const ME_IN_LIST = {
  rank: 2,
  userId: FAN.id,
  name: FAN.name,
  points: 30,
  correct: 3,
  total: 4,
  accuracy: 75,
};
const ME_OUTSIDE = {
  rank: 25,
  userId: FAN.id,
  name: FAN.name,
  points: 12,
  correct: 1,
  total: 3,
  accuracy: 33,
};

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function parseUrl(url) {
  const [path, query = ""] = url.split("?");
  return { path, params: new URLSearchParams(query) };
}

function setupOverall({
  entries = [TOP, ME_IN_LIST],
  pagination = { page: 1, limit: 10, total: 2, totalPages: 1 },
  me = ME_IN_LIST,
  onList,
  onMe,
} = {}) {
  const state = { entries: [...entries], pagination: { ...pagination }, me, listCalls: [], meCalls: 0 };

  const mock = mockFetch(async ({ url, method, headers }) => {
    if (url === "/api/auth/me" && method === "GET") return { user: FAN };
    const { path, params } = parseUrl(url);

    if (path === "/api/leaderboard" && method === "GET") {
      state.listCalls.push({ params, headers });
      if (onList) return onList({ state, params, call: state.listCalls.length });
      return { leaderboard: state.entries, pagination: state.pagination };
    }
    if (path === "/api/leaderboard/me" && method === "GET") {
      state.meCalls += 1;
      if (onMe) return onMe({ state, call: state.meCalls });
      return { entry: state.me };
    }
    return { status: 404, body: { error: "Route not found" } };
  });

  return { ...mock, state };
}

function setupMatch({
  entries = [TOP, ME_IN_LIST],
  pagination = { page: 1, limit: 10, total: 2, totalPages: 1 },
  me = ME_IN_LIST,
} = {}) {
  const balls = [ballData(1, { runs: 4 })];
  const state = { entries: [...entries], pagination: { ...pagination }, me, listCalls: [], meCalls: 0 };

  const mock = mockFetch(async ({ url, method, headers }) => {
    const { path, params } = parseUrl(url);

    if (path === "/api/auth/me" && method === "GET") return { user: FAN };
    if (path === "/api/matches/demo" && method === "GET") {
      return { match: DEMO_MATCH, live: liveFromBalls(balls) };
    }
    if (path === "/api/matches/demo/simulate") return { running: true };
    if (path === "/api/matches/demo/balls") {
      const since = Number(params.get("since") ?? "0");
      return { balls: balls.filter((ball) => ball.seq > since) };
    }
    if (path === "/api/matches/demo/predictions" && method === "GET") {
      return {
        open: { cycle: 1, innings: 1, over: 1 },
        buckets: ["0-5", "6-10", "11+"],
        counts: { "0-5": 1, "6-10": 2, "11+": 0 },
      };
    }
    if (path === "/api/matches/demo/predictions/me") return { predictions: [] };
    if (path === "/api/matches/demo/leaderboard" && method === "GET") {
      state.listCalls.push({ params, headers });
      return { leaderboard: state.entries, pagination: state.pagination };
    }
    if (path === "/api/matches/demo/leaderboard/me" && method === "GET") {
      state.meCalls += 1;
      return { entry: state.me };
    }
    if (path === "/api/matches/demo/chat" && method === "GET") {
      return { messages: [] };
    }
    return { status: 404, body: { error: "Route not found" } };
  });

  return { ...mock, state, balls };
}

async function openOverall(entries = ["/leaderboard"]) {
  renderApp(entries);
  return screen.findByRole("heading", { name: "Overall leaderboard" });
}

describe("M5 leaderboard", () => {
  beforeEach(() => {
    FakeWebSocket.reset();
    vi.stubGlobal("WebSocket", FakeWebSocket);
  });

  it("shows a loading state, then the overall table with accessible headers and auth headers", async () => {
    seedSession(FAN);
    const gate = deferred();
    const meGate = deferred();
    const { calls } = setupOverall({
      onList: async () => gate.promise,
      onMe: async () => meGate.promise,
    });

    renderApp(["/leaderboard"]);
    expect(await screen.findByText("Loading leaderboard")).toBeInTheDocument();
    expect(screen.getByText("Loading your rank")).toBeInTheDocument();

    gate.resolve({ leaderboard: [TOP, ME_IN_LIST], pagination: { page: 1, limit: 10, total: 2, totalPages: 1 } });
    meGate.resolve({ entry: ME_IN_LIST });

    expect(await screen.findByRole("heading", { name: "Overall leaderboard" })).toBeInTheDocument();
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Rank",
      "Fan",
      "Points",
      "Correct",
      "Evaluated",
      "Accuracy",
    ]);

    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(3); // header + 2 fans
    expect(rows[1]).toHaveTextContent("#1");
    expect(rows[1]).toHaveTextContent("Asha");
    expect(rows[1]).toHaveTextContent("50");
    expect(rows[1]).toHaveTextContent("80%");
    expect(within(rows[1]).getAllByRole("cell").map((cell) => cell.getAttribute("data-label"))).toEqual([
      "Rank",
      "Fan",
      "Points",
      "Correct",
      "Evaluated",
      "Accuracy",
    ]);

    const listCall = calls.find((call) => call.url.startsWith("/api/leaderboard?"));
    const meCall = calls.find((call) => call.url === "/api/leaderboard/me");
    expect(listCall.url).toBe("/api/leaderboard?page=1&limit=10");
    expect(listCall.headers.Authorization).toBeUndefined();
    expect(meCall.headers.Authorization).toMatch(/^Bearer /);
  });

  it("marks the current user row and shows the current user rank card", async () => {
    seedSession(FAN);
    setupOverall();

    await openOverall();
    const table = await screen.findByRole("table");
    const meRow = within(table).getByText(FAN.name).closest("tr");
    expect(meRow).toHaveAttribute("data-current", "true");
    expect(within(meRow).getByText("You")).toBeInTheDocument();
    const topRow = within(table).getByText("Asha").closest("tr");
    expect(topRow).not.toHaveAttribute("data-current");
    expect(within(topRow).queryByText("You")).not.toBeInTheDocument();

    const card = screen.getByRole("heading", { name: "Your overall rank" }).closest("section");
    expect(within(card).getByText("#2")).toBeInTheDocument();
    expect(within(card).getByText("30")).toBeInTheDocument();
    expect(within(card).getByText("75%")).toBeInTheDocument();
  });

  it("shows the current user rank even when it is outside the current page", async () => {
    seedSession(FAN);
    setupOverall({ entries: [TOP, SECOND], pagination: { page: 1, limit: 10, total: 40, totalPages: 4 }, me: ME_OUTSIDE });

    await openOverall();
    const table = await screen.findByRole("table");
    expect(within(table).queryByText(FAN.name)).not.toBeInTheDocument();
    expect(within(table).queryByText("You")).not.toBeInTheDocument();

    const card = screen.getByRole("heading", { name: "Your overall rank" }).closest("section");
    expect(within(card).getByText("#25")).toBeInTheDocument();
    expect(within(card).getByText("33%")).toBeInTheDocument();
  });

  it("paginates with Previous and Next and requests the selected page", async () => {
    seedSession(FAN);
    const { calls } = setupOverall({
      onList: async ({ state, params }) => {
        const page = Number(params.get("page"));
        return {
          leaderboard: page === 2 ? [THIRD] : [TOP, SECOND],
          pagination: { page, limit: 10, total: 25, totalPages: 3 },
        };
      },
    });

    await openOverall();
    expect(await screen.findByText("Asha")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Chitra")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();

    const listCalls = calls.filter((call) => call.url.startsWith("/api/leaderboard?"));
    expect(listCalls.map((call) => new URLSearchParams(call.url.split("?")[1]).get("page"))).toEqual(["1", "2"]);
    expect(listCalls.every((call) => new URLSearchParams(call.url.split("?")[1]).get("limit") === "10")).toBe(true);
  });

  it("shows tied fans with the same rank from the backend and a Tied note", async () => {
    seedSession(FAN);
    const tiedA = { ...SECOND, rank: 2, userId: "u2", name: "Bilal" };
    const tiedB = { ...SECOND, rank: 2, userId: "u4", name: "Dev" };
    setupOverall({
      entries: [TOP, tiedA, tiedB],
      pagination: { page: 1, limit: 10, total: 3, totalPages: 1 },
      me: null,
    });

    await openOverall();
    const table = await screen.findByRole("table");
    expect(within(table).getAllByText("#2")).toHaveLength(2);
    expect(within(table).getAllByText("Tied")).toHaveLength(2);
    const topRow = within(table).getByText("Asha").closest("tr");
    expect(within(topRow).queryByText("Tied")).not.toBeInTheDocument();
  });

  it("shows empty and not-ranked states without 0% accuracy", async () => {
    seedSession(FAN);
    setupOverall({
      entries: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      me: null,
    });

    await openOverall();
    expect(await screen.findByRole("heading", { name: "No ranked fans yet" })).toBeInTheDocument();
    expect(screen.getByText("Not ranked yet")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.queryByText("0%")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows a dash when no predictions were evaluated", async () => {
    expect(accuracyLabel(null)).toBe("—");
    expect(accuracyLabel({ total: 0, accuracy: null })).toBe("—");
    expect(accuracyLabel({ total: 2, accuracy: 0 })).toBe("0%");

    seedSession(FAN);
    const unevaluated = { rank: 1, userId: "u1", name: "Asha", points: 0, correct: 0, total: 0, accuracy: null };
    setupOverall({
      entries: [unevaluated],
      pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      me: null,
    });

    await openOverall();
    const table = await screen.findByRole("table");
    expect(within(table).getByText("—")).toBeInTheDocument();
    expect(within(table).queryByText("0%")).not.toBeInTheDocument();
  });

  it("shows an API error with a working retry for the table", async () => {
    seedSession(FAN);
    setupOverall({
      onList: async ({ state, call }) => {
        if (call === 1) return { status: 500, body: { error: "Something went wrong" } };
        return { leaderboard: state.entries, pagination: state.pagination };
      },
    });

    renderApp(["/leaderboard"]);
    expect(await screen.findByRole("heading", { name: "Could not load the leaderboard" })).toBeInTheDocument();
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("shows a rank-card error with its own retry while the table stays visible", async () => {
    seedSession(FAN);
    const { state } = setupOverall({
      onMe: async ({ state: server, call }) => {
        if (call === 1) return { status: 500, body: { error: "Rank failed" } };
        return { entry: server.me };
      },
    });

    await openOverall();
    const table = await screen.findByRole("table");
    expect(within(table).getByText("Asha")).toBeInTheDocument();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Rank failed");
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(state.meCalls).toBe(2));
    const card = screen.getByRole("heading", { name: "Your overall rank" }).closest("section");
    await waitFor(() => expect(within(card).getByText("#2")).toBeInTheDocument());
  });

  it("sends a visitor without a session to login and does not call the leaderboard API", async () => {
    const { calls } = mockFetch(() => ({ status: 404, body: { error: "Route not found" } }));

    renderApp(["/leaderboard"]);
    expect(await screen.findByRole("heading", { name: "Log in to Krikbuzz Live" })).toBeInTheDocument();
    expect(calls.some((call) => call.url.includes("/leaderboard"))).toBe(false);
  });

  it("clears the session and returns to login when the rank request gets 401", async () => {
    seedSession(FAN);
    setupOverall({
      onMe: async () => ({ status: 401, body: { error: "Invalid or expired token" } }),
    });

    renderApp(["/leaderboard"]);
    expect(await screen.findByRole("heading", { name: "Log in to Krikbuzz Live" })).toBeInTheDocument();
    expect(sessionStorage.getItem("krikbuzz.session")).toBeNull();
  });

  it("renders the match leaderboard on the match page with its own rank card", async () => {
    seedSession(FAN);
    const { calls } = setupMatch();

    renderApp(["/matches/demo"]);
    expect(await screen.findByRole("heading", { name: "Match leaderboard" })).toBeInTheDocument();

    const table = await screen.findByRole("table", { name: "Match leaderboard table" });
    expect(within(table).getByText("Asha")).toBeInTheDocument();
    expect(within(table).getByText(FAN.name)).toBeInTheDocument();
    expect(within(table).getByText("You")).toBeInTheDocument();

    const card = screen.getByRole("heading", { name: "Your match rank" }).closest("section");
    expect(within(card).getByText("#2")).toBeInTheDocument();

    const listCall = calls.find((call) => call.url.startsWith("/api/matches/demo/leaderboard?"));
    const meCall = calls.find((call) => call.url === "/api/matches/demo/leaderboard/me");
    expect(listCall.url).toBe("/api/matches/demo/leaderboard?page=1&limit=10");
    expect(meCall.headers.Authorization).toMatch(/^Bearer /);
  });

  it("refreshes the match leaderboard on a leaderboard event, ignores other matches and unsubscribes on unmount", async () => {
    seedSession(FAN);
    const { state, calls } = setupMatch({ entries: [TOP], me: null });
    const view = renderApp(["/matches/demo"]);

    expect(await screen.findByRole("heading", { name: "Match leaderboard" })).toBeInTheDocument();
    await screen.findByRole("table", { name: "Match leaderboard table" });
    expect(screen.queryByText(FAN.name, { selector: ".leaderboard-name" })).not.toBeInTheDocument();
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    const socket = FakeWebSocket.last;
    socket.open();

    state.entries = [TOP, SECOND, ME_IN_LIST];
    state.me = ME_IN_LIST;
    socket.receive({ type: "leaderboard", matchId: "demo" });

    expect(await screen.findByText(FAN.name, { selector: ".leaderboard-name" })).toBeInTheDocument();
    await waitFor(() => expect(state.meCalls).toBe(2));
    expect(state.listCalls).toHaveLength(2);

    socket.receive({ type: "leaderboard", matchId: "other" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(state.listCalls).toHaveLength(2);
    expect(state.meCalls).toBe(2);

    const leaderboardCalls = () =>
      calls.filter(
        (call) =>
          call.url.startsWith("/api/matches/demo/leaderboard") &&
          !call.url.includes("/predictions"),
      ).length;
    view.unmount();
    const before = leaderboardCalls();
    emitFeatureEvent({ type: "leaderboard", matchId: "demo" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(leaderboardCalls()).toBe(before);
  });
});
