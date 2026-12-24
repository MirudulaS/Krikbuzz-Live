import { describe, it, expect, beforeEach, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderApp, seedSession, mockFetch, FakeWebSocket, ballData, liveFromBalls, makeToken, DEMO_MATCH, FAN } from "./helpers.jsx";
import { computeScorecard } from "../modules/match-centre/utils/scorecard.js";

function parseUrl(url) {
  const [path, query = ""] = url.split("?");
  return { path, params: new URLSearchParams(query) };
}

describe("M1-M3 integration: login -> match -> live updates -> logout", () => {
  beforeEach(() => {
    FakeWebSocket.reset();
    vi.stubGlobal("WebSocket", FakeWebSocket);
  });

  it("updates scoreboard and commentary from one live event, recovers gaps and cleans up on logout", async () => {
    const token = makeToken();
    let balls = [ballData(1, { runs: 4, commentary: "FOUR! First ball." })];
    let liveOverride = {};

    mockFetch(({ url, method }) => {
      const { path, params } = parseUrl(url);
      if (url === "/api/auth/login" && method === "POST") return { token, user: FAN };
      if (path === "/api/matches") return { matches: [DEMO_MATCH] };
      if (path === "/api/matches/demo") {
        return { match: DEMO_MATCH, live: liveFromBalls(balls, liveOverride) };
      }
      if (path === "/api/matches/demo/simulate") return { running: true, lastSeq: balls.at(-1).seq };
      if (path === "/api/matches/demo/balls") {
        const since = Number(params.get("since") ?? "0");
        return { balls: balls.filter((ball) => ball.seq > since) };
      }
      return { status: 404, body: { error: "Route not found" } };
    });

    renderApp(["/login"]);

    // M1: log in
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "fan@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password123" } });
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByRole("heading", { name: "Matches" })).toBeInTheDocument();

    // M2: match card uses the backend data
    expect(await screen.findByRole("heading", { name: "Demo Match" })).toBeInTheDocument();
    expect(screen.getByText("4/0")).toBeInTheDocument();

    // M2: open the match and load history
    fireEvent.click(screen.getByRole("link", { name: "View match" }));
    expect(await screen.findByRole("heading", { name: "Demo Match" })).toBeInTheDocument();
    expect(await screen.findByText("FOUR! First ball.")).toBeInTheDocument();
    expect(screen.getByLabelText("Chennai Challengers: 4 for 0")).toHaveTextContent("4/0");

    // M3: one managed WebSocket connection with since=lastSeq
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    const socket = FakeWebSocket.last;
    expect(socket.url).toContain("matchId=demo&since=1");
    socket.open();
    expect(await screen.findByText("Connected")).toBeInTheDocument();
    expect(screen.getAllByText("Live").length).toBeGreaterThan(0);

    // M3: live delivery with backend score summary
    const ball2 = ballData(2, { runs: 6, commentary: "SIX! Over the rope." });
    const updated = [...balls, ball2];
    const score2 = computeScorecard(updated);
    socket.receive({ ...ball2, type: "ball", score: score2, target: null });

    await waitFor(() =>
      expect(screen.getByLabelText("Chennai Challengers: 10 for 0")).toHaveTextContent("10/0"),
    );
    expect(screen.getByText("SIX! Over the rope.")).toBeInTheDocument();

    // M3: duplicate delivery is ignored
    socket.receive({ ...ball2, type: "ball", score: score2, target: null, commentary: "SIX duplicate" });
    expect(screen.queryByText("SIX duplicate")).not.toBeInTheDocument();
    expect(screen.getAllByText("SIX! Over the rope.")).toHaveLength(1);

    // M3: gap detection triggers REST recovery and reconciliation
    const missing = [
      ballData(3, { runs: 1, commentary: "Delivery 3 recovered" }),
      ballData(4, { runs: 1, commentary: "Delivery 4 recovered" }),
      ballData(5, { runs: 2, commentary: "Delivery 5 live" }),
    ];
    const withMissing = [...updated, ...missing];
    const score5 = computeScorecard(withMissing);
    balls = withMissing;
    liveOverride = { lastSeq: 5 };
    socket.receive({ ...missing[2], type: "ball", score: score5, target: null });

    expect(await screen.findByText("Delivery 3 recovered")).toBeInTheDocument();
    expect(screen.getByText("Delivery 4 recovered")).toBeInTheDocument();
    expect(screen.getByText("Delivery 5 live")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByLabelText("Chennai Challengers: 14 for 0")).toHaveTextContent("14/0"),
    );
    const list = screen.getByRole("list", { name: /Ball-by-ball commentary/i });
    const texts = within(list)
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(texts.findIndex((text) => text.includes("FOUR! First ball."))).toBeLessThan(
      texts.findIndex((text) => text.includes("Delivery 3 recovered")),
    );
    expect(texts.findIndex((text) => text.includes("Delivery 3 recovered"))).toBeLessThan(
      texts.findIndex((text) => text.includes("Delivery 5 live")),
    );

    // M3 + M1: logout closes the connection and clears the session
    fireEvent.click(screen.getAllByRole("button", { name: /log out/i })[0]);
    expect(await screen.findByRole("heading", { name: "Log in to Krikbuzz Live" })).toBeInTheDocument();
    expect(socket.closed).toBe(true);
    expect(sessionStorage.getItem("krikbuzz.session")).toBeNull();
  });

  it("shows an error state with retry when the match cannot be loaded", async () => {
    seedSession(FAN);
    mockFetch(({ url }) => {
      const { path } = parseUrl(url);
      if (path === "/api/matches/demo") return { status: 404, body: { error: "Match not found" } };
      return { status: 404, body: { error: "Route not found" } };
    });
    renderApp(["/matches/demo"]);
    expect(await screen.findByRole("heading", { name: "Could not load this match" })).toBeInTheDocument();
    expect(screen.getByText("Match not found")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(FakeWebSocket.instances).toHaveLength(0);
  });

  it("shows offline state when the browser is offline", async () => {
    seedSession(FAN);
    let online = false;
    Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => online });
    const balls = [ballData(1)];
    mockFetch(({ url }) => {
      const { path } = parseUrl(url);
      if (path === "/api/matches/demo") return { match: DEMO_MATCH, live: liveFromBalls(balls) };
      if (path === "/api/matches/demo/simulate") return { running: true };
      if (path === "/api/matches/demo/balls") return { balls };
      return { status: 404, body: {} };
    });

    renderApp(["/matches/demo"]);
    expect((await screen.findAllByText("OFFLINE")).length).toBeGreaterThan(0);
    expect(screen.getByText("Live updates unavailable")).toBeInTheDocument();
    expect(screen.getAllByText("Live · Offline").length).toBeGreaterThan(0);

    // Back online: the live indicator recovers after the socket opens.
    online = true;
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(FakeWebSocket.instances.length).toBeGreaterThan(0));
    FakeWebSocket.last.open();
    await waitFor(() => expect(screen.getAllByText("Live").length).toBeGreaterThan(0));

    Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => true });
  });
});
