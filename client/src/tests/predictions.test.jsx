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
import { emitFeatureEvent, subscribeFeatureEvents } from "../modules/live-engine/services/featureEvents.js";

const OPEN = { cycle: 1, innings: 1, over: 1 };
const BUCKETS = ["0-5", "6-10", "11+"];
const COUNTS = { "0-5": 3, "6-10": 5, "11+": 1 };
const PENDING = {
  id: "p1",
  matchId: "demo",
  cycle: 1,
  innings: 1,
  over: 1,
  bucket: "6-10",
  status: "pending",
  points: 0,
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

const bucketPattern = (bucket) => new RegExp(`^${bucket.replace("+", "\\+")}`);

// Mock the match detail endpoints and the three prediction endpoints.
function setupMatch({ open = OPEN, counts = COUNTS, predictions = [], onWindow, onHistory, onPredict } = {}) {
  const state = {
    open: { ...open },
    counts: { ...counts },
    predictions: [...predictions],
    balls: [ballData(1, { runs: 4 })],
    windowGets: 0,
    historyGets: 0,
    posts: 0,
  };

  const mock = mockFetch(async ({ url, method, body }) => {
    const { path, params } = parseUrl(url);

    if (path === "/api/auth/me" && method === "GET") return { user: FAN };
    if (path === "/api/matches/demo" && method === "GET") {
      return { match: DEMO_MATCH, live: liveFromBalls(state.balls) };
    }
    if (path === "/api/matches/demo/simulate") return { running: true };
    if (path === "/api/matches/demo/balls") {
      const since = Number(params.get("since") ?? "0");
      return { balls: state.balls.filter((ball) => ball.seq > since) };
    }
    if (path === "/api/matches/demo/predictions" && method === "GET") {
      state.windowGets += 1;
      return onWindow ? onWindow({ state, call: state.windowGets }) : { open: state.open, buckets: BUCKETS, counts: state.counts };
    }
    if (path === "/api/matches/demo/predictions/me" && method === "GET") {
      state.historyGets += 1;
      return onHistory ? onHistory({ state, call: state.historyGets }) : { predictions: state.predictions };
    }
    if (path === "/api/matches/demo/predictions" && method === "POST") {
      state.posts += 1;
      return onPredict ? onPredict({ state, body, call: state.posts }) : { status: 201, body: { prediction: { ...PENDING, ...body } } };
    }
    if (path === "/api/matches/demo/leaderboard" && method === "GET") {
      return { leaderboard: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } };
    }
    if (path === "/api/matches/demo/leaderboard/me" && method === "GET") {
      return { entry: null };
    }
    if (path === "/api/matches/demo/chat" && method === "GET") {
      return { messages: [] };
    }
    return { status: 404, body: { error: "Route not found" } };
  });

  return { ...mock, state };
}

async function openMatch() {
  renderApp(["/matches/demo"]);
  return screen.findByRole("heading", { name: "Predict the next over" });
}

describe("M4 predictions panel", () => {
  beforeEach(() => {
    FakeWebSocket.reset();
    vi.stubGlobal("WebSocket", FakeWebSocket);
  });

  it("shows a loading state, then the open over, the three buckets and counts", async () => {
    seedSession(FAN);
    const gate = deferred();
    const { calls } = setupMatch({ onWindow: async () => gate.promise });

    renderApp(["/matches/demo"]);
    expect(await screen.findByText("Loading predictions")).toBeInTheDocument();

    gate.resolve({ open: OPEN, buckets: BUCKETS, counts: COUNTS });

    expect(await screen.findByRole("heading", { name: "Predict the next over" })).toBeInTheDocument();
    expect(screen.getByText("Over 2")).toBeInTheDocument();
    expect(screen.getAllByText("1st innings").length).toBeGreaterThan(0);

    for (const bucket of BUCKETS) {
      expect(screen.getByRole("radio", { name: bucketPattern(bucket) })).toBeInTheDocument();
    }
    expect(screen.getByText("5 picks")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lock in prediction" })).toBeDisabled();

    const windowCall = calls.find((call) => call.url === "/api/matches/demo/predictions" && call.method === "GET");
    const historyCall = calls.find((call) => call.url === "/api/matches/demo/predictions/me");
    expect(windowCall.headers.Authorization).toBeUndefined();
    expect(historyCall.headers.Authorization).toMatch(/^Bearer /);
  });

  it("submits one prediction with the open over and locks the card after success", async () => {
    seedSession(FAN);
    const gate = deferred();
    const { calls, state } = setupMatch({
      onPredict: async ({ state: server, body }) => {
        await gate.promise;
        const prediction = { ...PENDING, ...body };
        server.predictions = [prediction];
        return { status: 201, body: { prediction } };
      },
    });

    await openMatch();
    fireEvent.click(await screen.findByRole("radio", { name: bucketPattern("6-10") }));
    const button = screen.getByRole("button", { name: "Lock in prediction" });
    expect(button).toBeEnabled();

    fireEvent.click(button);
    fireEvent.click(button);

    expect(await screen.findByRole("button", { name: "Saving pick..." })).toBeDisabled();
    await waitFor(() => expect(state.posts).toBe(1));
    expect(screen.getByRole("radio", { name: bucketPattern("6-10") })).toBeDisabled();

    gate.resolve();

    expect(await screen.findByText("Prediction saved for Over 2: 6-10 runs.")).toBeInTheDocument();
    expect(await screen.findByText("Your pick: 6-10 runs")).toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();

    const postCall = calls.find((call) => call.method === "POST" && call.url === "/api/matches/demo/predictions");
    expect(postCall.body).toEqual({ bucket: "6-10", over: 1 });
    expect(postCall.headers.Authorization).toMatch(/^Bearer /);

    const list = await screen.findByRole("list", { name: "Prediction history" });
    expect(within(list).getByText("Pending")).toBeInTheDocument();
  });

  it("shows the duplicate error and refreshes the screen until the saved pick is shown", async () => {
    seedSession(FAN);
    const existing = { ...PENDING, bucket: "6-10" };
    const { state } = setupMatch({
      onPredict: async ({ state: server }) => {
        server.predictions = [existing];
        return { status: 409, body: { error: "You have already predicted this over" } };
      },
    });

    await openMatch();
    fireEvent.click(await screen.findByRole("radio", { name: bucketPattern("6-10") }));
    fireEvent.click(screen.getByRole("button", { name: "Lock in prediction" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("You have already predicted this over");
    expect(await screen.findByText("Your pick: 6-10 runs")).toBeInTheDocument();
    await waitFor(() => expect(state.windowGets).toBe(2));
    expect(state.historyGets).toBe(2);

    const list = screen.getByRole("list", { name: "Prediction history" });
    expect(within(list).getByText("Pending")).toBeInTheDocument();
  });

  it("shows the closed-over error, clears the selection and loads the new open over", async () => {
    seedSession(FAN);
    const { state } = setupMatch({
      onPredict: async ({ state: server }) => {
        server.open = { cycle: 1, innings: 1, over: 2 };
        server.predictions = [
          { ...PENDING, id: "late", over: 1, bucket: "11+", status: "void", points: 0 },
        ];
        return {
          status: 409,
          body: { error: "Predictions for that over are closed", open: { cycle: 1, innings: 1, over: 2 } },
        };
      },
    });

    await openMatch();
    fireEvent.click(await screen.findByRole("radio", { name: bucketPattern("11+") }));
    fireEvent.click(screen.getByRole("button", { name: "Lock in prediction" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Predictions for that over are closed");
    expect(await screen.findByText("Over 3")).toBeInTheDocument();
    await waitFor(() => expect(state.windowGets).toBe(2));
    expect(state.historyGets).toBe(2);

    expect(screen.getByRole("radio", { name: bucketPattern("11+") })).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Lock in prediction" })).toBeDisabled();

    const list = await screen.findByRole("list", { name: "Prediction history" });
    expect(within(list).getByText("Void")).toBeInTheDocument();
    expect(within(list).getByText("0 pts")).toBeInTheDocument();
    expect(within(list).getByText(/Over 2/)).toBeInTheDocument();
  });

  it("keeps the form usable after a network error and shows the rate limit message", async () => {
    seedSession(FAN);
    let attempt = 0;
    const { state } = setupMatch({
      onPredict: async ({ state: server, body }) => {
        attempt += 1;
        if (attempt === 1) throw new TypeError("Failed to fetch");
        if (attempt === 2) return { status: 429, body: { error: "Too many predictions. Try again shortly." } };
        const prediction = { ...PENDING, ...body };
        server.predictions = [prediction];
        return { status: 201, body: { prediction } };
      },
    });

    await openMatch();
    fireEvent.click(await screen.findByRole("radio", { name: bucketPattern("11+") }));
    fireEvent.click(screen.getByRole("button", { name: "Lock in prediction" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Network error. Check your connection and try again.");
    expect(screen.getByRole("button", { name: "Lock in prediction" })).toBeEnabled();
    expect(screen.getByRole("radio", { name: bucketPattern("11+") })).toBeChecked();

    fireEvent.click(screen.getByRole("button", { name: "Lock in prediction" }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Too many predictions. Try again shortly."),
    );

    fireEvent.click(screen.getByRole("button", { name: "Lock in prediction" }));
    expect(await screen.findByText("Your pick: 11+ runs")).toBeInTheDocument();
    expect(state.posts).toBe(3);
  });

  it("shows history with the backend status, actual runs and points", async () => {
    seedSession(FAN);
    setupMatch({
      predictions: [
        { ...PENDING, id: "p1", over: 1, bucket: "6-10", status: "pending", points: 0 },
        { id: "p2", matchId: "demo", cycle: 1, innings: 1, over: 0, bucket: "0-5", status: "scored", points: 10, actualRuns: 4 },
        { id: "p3", matchId: "demo", cycle: 1, innings: 1, over: 2, bucket: "11+", status: "void", points: 0 },
      ],
    });

    await openMatch();
    const list = await screen.findByRole("list", { name: "Prediction history" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(screen.getByText("3 in this match")).toBeInTheDocument();

    expect(rows[0]).toHaveTextContent("6-10 runs");
    expect(rows[0]).toHaveTextContent("Pending");
    expect(rows[0]).toHaveTextContent("Awaiting result");

    expect(rows[1]).toHaveTextContent("0-5 runs");
    expect(rows[1]).toHaveTextContent("Scored");
    expect(rows[1]).toHaveTextContent("10 pts");
    expect(rows[1]).toHaveTextContent("4 runs");

    expect(rows[2]).toHaveTextContent("11+ runs");
    expect(rows[2]).toHaveTextContent("Void");
    expect(rows[2]).toHaveTextContent("0 pts");

    // The pending pick for the open over locks the card.
    expect(screen.getByText("Your pick: 6-10 runs")).toBeInTheDocument();
    expect(screen.getByText("Your prediction is in. Points appear when this over ends.")).toBeInTheDocument();
  });

  it("shows the empty history state when the user has no predictions", async () => {
    seedSession(FAN);
    setupMatch();

    await openMatch();
    expect(await screen.findByRole("heading", { name: "No predictions yet" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: bucketPattern("0-5") })).toBeInTheDocument();
  });

  it("shows an error state with retry when the open window cannot be loaded", async () => {
    seedSession(FAN);
    setupMatch({
      onWindow: async ({ state, call }) => {
        if (call === 1) return { status: 500, body: { error: "Something went wrong" } };
        return { open: state.open, buckets: BUCKETS, counts: state.counts };
      },
    });

    renderApp(["/matches/demo"]);
    expect(await screen.findByRole("heading", { name: "Could not load predictions" })).toBeInTheDocument();
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("radio", { name: bucketPattern("6-10") })).toBeInTheDocument();
  });

  it("shows a history error with its own retry while the pick card stays usable", async () => {
    seedSession(FAN);
    setupMatch({
      onHistory: async ({ state, call }) => {
        if (call === 1) return { status: 500, body: { error: "Something went wrong" } };
        return { predictions: state.predictions };
      },
    });

    await openMatch();
    expect(screen.getByRole("radio", { name: bucketPattern("0-5") })).toBeInTheDocument();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Something went wrong");

    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "No predictions yet" })).toBeInTheDocument();
  });

  it("refreshes the open over when the live match moves to the next over", async () => {
    seedSession(FAN);
    const { state } = setupMatch({
      onWindow: async ({ state: server, call }) => {
        if (call === 1) return { open: { cycle: 1, innings: 1, over: 1 }, buckets: BUCKETS, counts: COUNTS };
        return { open: { cycle: 1, innings: 1, over: 2 }, buckets: BUCKETS, counts: COUNTS };
      },
    });

    await openMatch();
    expect(await screen.findByText("Over 2")).toBeInTheDocument();

    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    const socket = FakeWebSocket.last;
    socket.open();
    socket.receive({ type: "ball", ...ballData(2, { over: 1, ball: 1, runs: 0 }) });

    expect(await screen.findByText("Over 3")).toBeInTheDocument();
    await waitFor(() => expect(state.windowGets).toBe(2));
  });

  it("refreshes on a leaderboard event and removes the subscription on unmount", async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeFeatureEvents(listener);
    emitFeatureEvent({ type: "leaderboard", matchId: "demo" });
    unsubscribe();
    emitFeatureEvent({ type: "leaderboard", matchId: "demo" });
    expect(listener).toHaveBeenCalledTimes(1);

    seedSession(FAN);
    const { state, calls } = setupMatch();
    const view = renderApp(["/matches/demo"]);
    await screen.findByRole("heading", { name: "Predict the next over" });

    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    const socket = FakeWebSocket.last;
    socket.open();

    state.predictions = [{ ...PENDING, status: "scored", points: 10, actualRuns: 6 }];
    socket.receive({ type: "leaderboard", matchId: "demo" });

    const list = await screen.findByRole("list", { name: "Prediction history" });
    await waitFor(() => expect(within(list).getByText("10 pts")).toBeInTheDocument());
    expect(state.historyGets).toBe(2);

    view.unmount();
    const callsAfterUnmount = calls.length;
    emitFeatureEvent({ type: "leaderboard", matchId: "demo" });
    await waitFor(() => expect(calls.length).toBe(callsAfterUnmount));
  });

  it("clears the session and returns to login when a prediction request gets 401", async () => {
    seedSession(FAN);
    setupMatch({
      onHistory: async () => ({ status: 401, body: { error: "Invalid or expired token" } }),
    });

    renderApp(["/matches/demo"]);
    expect(await screen.findByRole("heading", { name: "Log in to Krikbuzz Live" })).toBeInTheDocument();
    expect(sessionStorage.getItem("krikbuzz.session")).toBeNull();
  });

  it("sends a visitor without a session to login and does not call the prediction API", async () => {
    const { calls } = setupMatch();

    renderApp(["/matches/demo"]);
    expect(await screen.findByRole("heading", { name: "Log in to Krikbuzz Live" })).toBeInTheDocument();
    expect(calls.some((call) => call.url.includes("/predictions"))).toBe(false);
  });
});
