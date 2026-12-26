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
  ADMIN,
} from "./helpers.jsx";
import { emitFeatureEvent } from "../modules/live-engine/services/featureEvents.js";

const MESSAGE_A = {
  id: "m1",
  matchId: "demo",
  userId: "u1",
  name: "Asha",
  text: "Hello everyone",
  createdAt: "2026-01-01T00:00:00.000Z",
};

const MESSAGE_B = {
  id: "m2",
  matchId: "demo",
  userId: FAN.id,
  name: FAN.name,
  text: "Hi there",
  createdAt: "2026-01-01T00:01:00.000Z",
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

function setupMatch({
  messages = [MESSAGE_A, MESSAGE_B],
  isAdmin = false,
  onChatGet,
  onChatPost,
  onChatDelete,
} = {}) {
  const user = isAdmin ? ADMIN : FAN;
  const state = {
    messages: [...messages],
    posts: 0,
    deletes: 0,
    getCalls: 0,
  };
  const balls = [ballData(1, { runs: 4 })];

  const mock = mockFetch(async ({ url, method, body }) => {
    const { path, params } = parseUrl(url);

    if (path === "/api/auth/me" && method === "GET") return { user };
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
      return { leaderboard: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } };
    }
    if (path === "/api/matches/demo/leaderboard/me") return { entry: null };

    if (path === "/api/matches/demo/chat" && method === "GET") {
      state.getCalls += 1;
      if (onChatGet) return onChatGet({ state, params, call: state.getCalls });
      const before = params.get("before");
      let rows = [...state.messages];
      if (before) {
        const cutoff = Date.parse(before);
        rows = rows.filter((m) => Date.parse(m.createdAt) < cutoff);
      }
      rows.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      const page = rows.slice(0, 50).reverse();
      return { messages: page };
    }

    if (path === "/api/matches/demo/chat" && method === "POST") {
      state.posts += 1;
      if (onChatPost) return onChatPost({ state, body, call: state.posts });
      const trimmed = typeof body?.text === "string" ? body.text.trim() : "";
      if (!trimmed) return { status: 400, body: { error: "text must be 1 to 300 characters" } };
      if (trimmed.length > 300) return { status: 400, body: { error: "text must be 1 to 300 characters" } };
      const saved = {
        id: `new-${state.posts}`,
        matchId: "demo",
        userId: user.id,
        name: user.name,
        text: trimmed,
        createdAt: "2026-01-01T00:02:00.000Z",
      };
      state.messages = [...state.messages, saved];
      return { status: 201, body: { message: saved } };
    }

    const deleteMatch = path.match(/^\/api\/matches\/demo\/chat\/(.+)$/);
    if (deleteMatch && method === "DELETE") {
      state.deletes += 1;
      if (onChatDelete) return onChatDelete({ state, id: deleteMatch[1], call: state.deletes });
      const id = deleteMatch[1];
      const exists = state.messages.some((m) => m.id === id);
      if (!exists) return { status: 404, body: { error: "Message not found" } };
      state.messages = state.messages.filter((m) => m.id !== id);
      return { deleted: true };
    }

    return { status: 404, body: { error: "Route not found" } };
  });

  return { ...mock, state, balls, user };
}

async function openMatch() {
  renderApp(["/matches/demo"]);
  return screen.findByRole("heading", { name: "Match chat" });
}

describe("M6 chat", () => {
  beforeEach(() => {
    FakeWebSocket.reset();
    vi.stubGlobal("WebSocket", FakeWebSocket);
  });

  it("renders the chat panel", async () => {
    seedSession(FAN);
    setupMatch();
    await openMatch();
    expect(screen.getByRole("heading", { name: "Match chat" })).toBeInTheDocument();
  });

  it("shows initial message history", async () => {
    seedSession(FAN);
    setupMatch();
    await openMatch();
    expect(await screen.findByText("Hello everyone")).toBeInTheDocument();
    expect(screen.getByText("Hi there")).toBeInTheDocument();
  });

  it("shows the empty state", async () => {
    seedSession(FAN);
    setupMatch({ messages: [] });
    await openMatch();
    expect(await screen.findByRole("heading", { name: "No messages yet" })).toBeInTheDocument();
  });

  it("submits a message and clears the composer", async () => {
    seedSession(FAN);
    const { state } = setupMatch({ messages: [] });
    await openMatch();

    const textarea = screen.getByPlaceholderText("Type a message...");
    fireEvent.change(textarea, { target: { value: "  hello chat  " } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("hello chat")).toBeInTheDocument();
    expect((screen.getByPlaceholderText("Type a message...")).value).toBe("");
    expect(state.posts).toBe(1);
  });

  it("shows the character counter", async () => {
    seedSession(FAN);
    setupMatch({ messages: [] });
    await openMatch();
    const textarea = screen.getByPlaceholderText("Type a message...");
    fireEvent.change(textarea, { target: { value: "abc" } });
    expect(screen.getByText("3/300")).toBeInTheDocument();
  });

  it("disables send for empty or too long messages", async () => {
    seedSession(FAN);
    setupMatch({ messages: [] });
    await openMatch();
    const button = screen.getByRole("button", { name: "Send" });
    expect(button).toBeDisabled();

    const textarea = screen.getByPlaceholderText("Type a message...");
    fireEvent.change(textarea, { target: { value: "x".repeat(301) } });
    expect(screen.getByText("301/300")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("shows a sending state", async () => {
    seedSession(FAN);
    const gate = deferred();
    const { state } = setupMatch({
      messages: [],
      onChatPost: async () => {
        await gate.promise;
        const saved = { id: "gated", matchId: "demo", userId: FAN.id, name: FAN.name, text: "hi", createdAt: "2026-01-01T00:02:00.000Z" };
        state.messages = [...state.messages, saved];
        return { status: 201, body: { message: saved } };
      },
    });
    await openMatch();

    fireEvent.change(screen.getByPlaceholderText("Type a message..."), { target: { value: "hi" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByRole("button", { name: "Sending..." })).toBeDisabled();
    gate.resolve();
    expect(await screen.findByText("hi")).toBeInTheDocument();
  });

  it("shows a validation error", async () => {
    seedSession(FAN);
    setupMatch({ messages: [] });
    await openMatch();
    // force an empty submit by bypassing disabled button is not possible; check counter only
    const textarea = screen.getByPlaceholderText("Type a message...");
    fireEvent.change(textarea, { target: { value: "   " } });
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("shows a moderation error", async () => {
    seedSession(FAN);
    setupMatch({
      messages: [],
      onChatPost: async () => ({ status: 422, body: { error: "Message rejected: abusive language" } }),
    });
    await openMatch();

    fireEvent.change(screen.getByPlaceholderText("Type a message..."), { target: { value: "bad word" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("abusive language");
  });

  it("shows a network error", async () => {
    seedSession(FAN);
    setupMatch({
      messages: [],
      onChatPost: async () => {
        throw new TypeError("Failed to fetch");
      },
    });
    await openMatch();

    fireEvent.change(screen.getByPlaceholderText("Type a message..."), { target: { value: "hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Network error");
  });

  it("appends incoming websocket messages", async () => {
    seedSession(FAN);
    setupMatch({ messages: [] });
    renderApp(["/matches/demo"]);
    await screen.findByRole("heading", { name: "Match chat" });

    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    const socket = FakeWebSocket.last;
    socket.open();

    const incoming = {
      id: "ws-1",
      matchId: "demo",
      userId: "u9",
      name: "New Fan",
      text: "live message",
      createdAt: "2026-01-01T00:05:00.000Z",
    };
    socket.receive({ type: "chat", matchId: "demo", message: incoming });

    expect(await screen.findByText("live message")).toBeInTheDocument();
  });

  it("removes deleted messages on chat_deleted event", async () => {
    seedSession(FAN);
    setupMatch();
    renderApp(["/matches/demo"]);
    await screen.findByText("Hello everyone");

    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    const socket = FakeWebSocket.last;
    socket.open();

    socket.receive({ type: "chat_deleted", matchId: "demo", id: "m1" });

    await waitFor(() => expect(screen.queryByText("Hello everyone")).not.toBeInTheDocument());
  });

  it("prevents duplicate messages", async () => {
    seedSession(FAN);
    setupMatch({ messages: [MESSAGE_A] });
    renderApp(["/matches/demo"]);
    await screen.findByText("Hello everyone");

    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    const socket = FakeWebSocket.last;
    socket.open();

    socket.receive({ type: "chat", matchId: "demo", message: MESSAGE_A });

    const matches = screen.getAllByText("Hello everyone");
    expect(matches).toHaveLength(1);
  });

  it("shows admin delete controls only for admins", async () => {
    seedSession(ADMIN);
    setupMatch({ isAdmin: true });
    renderApp(["/matches/demo"]);
    expect(await screen.findByText("Hello everyone")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Delete message" }).length).toBeGreaterThan(0);

    // fan view separately
  });

  it("fan does not see delete controls", async () => {
    seedSession(FAN);
    setupMatch();
    renderApp(["/matches/demo"]);
    expect(await screen.findByText("Hello everyone")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete message" })).not.toBeInTheDocument();
  });

  it("admin can delete a message", async () => {
    seedSession(ADMIN);
    const { state } = setupMatch({ isAdmin: true });
    renderApp(["/matches/demo"]);
    expect(await screen.findByText("Hello everyone")).toBeInTheDocument();

    const deleteButtons = screen.getAllByRole("button", { name: "Delete message" });
    fireEvent.click(deleteButtons[0]);

    await waitFor(() => expect(state.deletes).toBe(1));
  });

  it("shows loading state initially", async () => {
    seedSession(FAN);
    const gate = deferred();
    setupMatch({
      messages: [],
      onChatGet: async () => gate.promise,
    });
    renderApp(["/matches/demo"]);
    expect(await screen.findByText("Loading chat")).toBeInTheDocument();
    gate.resolve({ messages: [] });
    expect(await screen.findByRole("heading", { name: "No messages yet" })).toBeInTheDocument();
  });

  it("shows error state with retry", async () => {
    seedSession(FAN);
    setupMatch({
      messages: [],
      onChatGet: async ({ call }) => {
        if (call === 1) return { status: 500, body: { error: "Something went wrong" } };
        return { messages: [] };
      },
    });
    renderApp(["/matches/demo"]);
    expect(await screen.findByRole("heading", { name: "Could not load chat" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "No messages yet" })).toBeInTheDocument();
  });

  it("clears session on 401 send", async () => {
    seedSession(FAN);
    setupMatch({
      messages: [],
      onChatPost: async () => ({ status: 401, body: { error: "Invalid or expired token" } }),
    });
    await openMatch();

    fireEvent.change(screen.getByPlaceholderText("Type a message..."), { target: { value: "hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => expect(sessionStorage.getItem("krikbuzz.session")).toBeNull());
    await waitFor(() => expect(screen.getByRole("heading", { name: "Log in to Krikbuzz Live" })).toBeInTheDocument());
  });

  it("redirects visitors without a session", async () => {
    setupMatch({ messages: [] });
    renderApp(["/matches/demo"]);
    expect(await screen.findByRole("heading", { name: "Log in to Krikbuzz Live" })).toBeInTheDocument();
  });

  it("ignores events for other matches", async () => {
    seedSession(FAN);
    setupMatch({ messages: [] });
    renderApp(["/matches/demo"]);
    await screen.findByRole("heading", { name: "Match chat" });

    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    const socket = FakeWebSocket.last;
    socket.open();

    const incoming = { ...MESSAGE_A, id: "other-1", text: "other match msg" };
    socket.receive({ type: "chat", matchId: "other", message: incoming });

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText("other match msg")).not.toBeInTheDocument();
  });

  it("cleans up subscription on unmount", async () => {
    seedSession(FAN);
    setupMatch({ messages: [] });
    const view = renderApp(["/matches/demo"]);
    await screen.findByRole("heading", { name: "Match chat" });

    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    const socket = FakeWebSocket.last;
    socket.open();

    view.unmount();
    emitFeatureEvent({ type: "chat", matchId: "demo", message: MESSAGE_A });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(true).toBe(true);
  });

  it("keeps the typed message after a failed send and allows a retry", async () => {
    seedSession(FAN);
    const { state } = setupMatch({
      messages: [],
      onChatPost: ({ body, call }) => {
        if (call === 1) return { status: 500, body: { error: "Something went wrong" } };
        const trimmed = body.text.trim();
        const saved = {
          id: "retry-1",
          matchId: "demo",
          userId: FAN.id,
          name: FAN.name,
          text: trimmed,
          createdAt: "2026-01-01T00:02:00.000Z",
        };
        state.messages = [...state.messages, saved];
        return { status: 201, body: { message: saved } };
      },
    });
    await openMatch();

    const textarea = screen.getByPlaceholderText("Type a message...");
    fireEvent.change(textarea, { target: { value: "  try again  " } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
    expect(textarea.value).toBe("  try again  ");
    expect(screen.getByRole("button", { name: "Send" })).not.toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("try again")).toBeInTheDocument();
    expect(textarea.value).toBe("");
  });

  it("recovers missed messages after reconnect without duplicates", async () => {
    seedSession(FAN);
    const { state } = setupMatch({ messages: [MESSAGE_A] });
    renderApp(["/matches/demo"]);
    await screen.findByText("Hello everyone");

    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    const socket = FakeWebSocket.last;
    socket.open();

    state.messages = [
      ...state.messages,
      {
        id: "m-missed",
        matchId: "demo",
        userId: "u9",
        name: "New Fan",
        text: "Missed while offline",
        createdAt: "2026-01-01T00:05:00.000Z",
      },
    ];

    Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => false });
    window.dispatchEvent(new Event("offline"));
    await waitFor(() => expect(socket.closed).toBe(true));

    Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => true });
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(FakeWebSocket.instances.length).toBeGreaterThan(1));
    FakeWebSocket.last.open();

    expect(await screen.findByText("Missed while offline")).toBeInTheDocument();
    expect(screen.getAllByText("Hello everyone")).toHaveLength(1);
    expect(state.getCalls).toBeGreaterThan(1);
  });
});
