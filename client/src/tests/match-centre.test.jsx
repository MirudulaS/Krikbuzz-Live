import { describe, it, expect, beforeEach, vi } from "vitest";
import { fireEvent, screen, render, waitFor } from "@testing-library/react";
import { computeScorecard, computeInningsScores } from "../modules/match-centre/utils/scorecard.js";
import {
  ballsRemaining,
  matchResult,
  requiredRunRate,
  runsNeeded,
} from "../modules/match-centre/utils/cricketDisplay.js";
import { useMatches } from "../modules/match-centre/hooks/useMatches.js";
import { buildMatchCard } from "../modules/match-centre/utils/matchCard.js";
import { teamAbbrev, inningsLabel } from "../modules/match-centre/utils/format.js";
import { buildLoadedState, createLiveState, liveStore } from "../modules/live-engine/state/liveMatchStore.js";
import Scoreboard from "../modules/match-centre/components/Scoreboard.jsx";
import { renderApp, seedSession, mockFetch, ballData, liveFromBalls, DEMO_MATCH, FAN } from "./helpers.jsx";

function MatchesHookProbe() {
  const { matches, loading } = useMatches();

  if (loading) return <p>Loading matches</p>;

  return (
    <div>
      {matches.map((match) => (
        <p key={match.id}>
          {match.title}: {match.score?.runs ?? "No score"}
        </p>
      ))}
    </div>
  );
}

const ball = (overrides = {}) => ({
  innings: 1,
  runs: 0,
  legal: true,
  extras: { type: "none", runs: 0 },
  ...overrides,
});

describe("M2 scorecard utilities", () => {
  it("matches the backend scorecard rules", () => {
    expect(computeScorecard([])).toEqual({
      runs: 0,
      batRuns: 0,
      extraRuns: 0,
      wickets: 0,
      legalBalls: 0,
      overs: "0.0",
      runRate: 0,
    });
    const card = computeScorecard([
      ball({ runs: 4 }),
      ball({ legal: false, extras: { type: "wide", runs: 1 } }),
      ball({ runs: 2, legal: false, extras: { type: "noball", runs: 1 } }),
      ball({ runs: 1 }),
    ]);
    expect(card.runs).toBe(9);
    expect(card.legalBalls).toBe(2);
    expect(card.overs).toBe("0.2");
    expect(card.runRate).toBe(27);
  });

  it("counts wickets, overs and innings separately", () => {
    const balls = [
      ...Array.from({ length: 7 }, (_, i) => ball({ innings: 1, runs: i === 0 ? 4 : 0, wicket: i === 2 ? { kind: "bowled", playerOut: "A" } : undefined })),
      ball({ innings: 2, runs: 6 }),
    ];
    const scores = computeInningsScores(balls);
    expect(scores[1].overs).toBe("1.1");
    expect(scores[1].wickets).toBe(1);
    expect(scores[1].runs).toBe(4);
    expect(scores[2].runs).toBe(6);
    expect(scores[2].overs).toBe("0.1");
  });

  it("computes target helpers and results", () => {
    const card = computeScorecard([ball({ runs: 4 }), ball({ runs: 2 })]);
    expect(ballsRemaining(card, 20)).toBe(118);
    expect(runsNeeded(card, 100)).toBe(94);
    expect(requiredRunRate(card, 100, 20)).toBe(4.78);
    expect(requiredRunRate(card, null, 20)).toBeNull();

    const match = { teams: ["Team A", "Team B"] };
    expect(matchResult(match, { 1: { runs: 150, wickets: 8 }, 2: { runs: 151, wickets: 4 } })).toBe("Team B won by 6 wickets");
    expect(matchResult(match, { 1: { runs: 150, wickets: 8 }, 2: { runs: 120, wickets: 10 } })).toBe("Team A won by 30 runs");
    expect(matchResult(match, { 1: { runs: 150, wickets: 8 }, 2: { runs: 150, wickets: 10 } })).toBe("Match tied");
    expect(matchResult(match, { 1: { runs: 150, wickets: 8 } })).toBeNull();
  });

  it("formats team abbreviations and innings labels", () => {
    expect(teamAbbrev("Chennai Challengers")).toBe("CC");
    expect(teamAbbrev("Reds")).toBe("RED");
    expect(teamAbbrev("")).toBe("—");
    expect(inningsLabel(1)).toBe("1st innings");
    expect(inningsLabel(2)).toBe("2nd innings");
  });

  it("builds a completed match card from the detail response", () => {
    const card = buildMatchCard({
      match: DEMO_MATCH,
      detail: {
        match: DEMO_MATCH,
        live: {
          cycle: 1,
          innings: 2,
          complete: true,
          batting: "Mumbai Mavericks",
          bowling: "Chennai Challengers",
          score: { runs: 151, batRuns: 140, extraRuns: 11, wickets: 4, legalBalls: 110, overs: "18.2", runRate: 8.24 },
          target: 151,
          lastSeq: 220,
        },
      },
      running: true,
    });
    expect(card.phase).toBe("completed");
    expect(card.result).toBe("Mumbai Mavericks won by 6 wickets");
    expect(card.score.overs).toBe("18.2");
  });

  it("builds a live and an upcoming match card with safe fallbacks", () => {
    const live = buildMatchCard({
      match: DEMO_MATCH,
      detail: { match: DEMO_MATCH, live: liveFromBalls([ballData(1, { runs: 4 })]) },
      running: true,
    });
    expect(live.phase).toBe("live");
    expect(live.score.runs).toBe(4);
    expect(live.batting).toBe("Chennai Challengers");

    const upcoming = buildMatchCard({
      match: { ...DEMO_MATCH, status: "upcoming" },
      detail: { match: { ...DEMO_MATCH, status: "upcoming" }, live: null },
      running: false,
    });
    expect(upcoming.phase).toBe("upcoming");
    expect(upcoming.score).toBeNull();
    expect(upcoming.result).toBeNull();

    expect(buildMatchCard({ match: { id: "bad" }, detail: null })).toBeNull();
  });
});

describe("M2 scoreboard component", () => {
  beforeEach(() => {
    liveStore.reset();
  });

  it("renders the score, overs, run rate, innings and players from one state", () => {
    const balls = [
      ballData(1, { runs: 4, commentary: "FOUR!" }),
      ballData(2, { runs: 1 }),
      ballData(3, { runs: 0 }),
    ];
    const detail = { match: DEMO_MATCH, live: liveFromBalls(balls) };
    liveStore.setLoaded(buildLoadedState("demo", { detail, running: true, balls }));
    render(<Scoreboard />);

    expect(screen.getByRole("heading", { name: "Demo Match" })).toBeInTheDocument();
    expect(screen.getByLabelText("Chennai Challengers: 5 for 0")).toHaveTextContent("5/0");
    expect(screen.getByText("0.3 overs")).toBeInTheDocument();
    expect(screen.getByText("10.00")).toBeInTheDocument();
    expect(screen.getByText("1st innings")).toBeInTheDocument();
    expect(screen.getByText("Arjun Rao & Vikram Iyer")).toBeInTheDocument();
    expect(screen.getAllByText("Chennai Challengers").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Mumbai Mavericks").length).toBeGreaterThan(0);
    expect(screen.getByText("Target")).toBeInTheDocument();
    expect(screen.getByText("Set after the first innings")).toBeInTheDocument();
  });

  it("renders the second innings with target and required run rate", () => {
    const balls = [
      ballData(1, { runs: 4 }),
      ballData(2, { runs: 2 }),
      ballData(3, { innings: 2, runs: 3, extras: { type: "none", runs: 0 } }),
    ];
    const detail = { match: DEMO_MATCH, live: liveFromBalls(balls, { innings: 2 }) };
    liveStore.setLoaded(buildLoadedState("demo", { detail, running: true, balls }));
    render(<Scoreboard />);

    expect(screen.getByText("2nd innings")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument(); // target = 6 + 1
    expect(screen.getByText(/4 runs needed from 119 balls/)).toBeInTheDocument();
    expect(screen.getByText(/Required rate:/)).toBeInTheDocument();
  });

  it("handles an upcoming match with missing values", () => {
    const upcoming = { ...DEMO_MATCH, status: "upcoming" };
    const detail = { match: upcoming, live: null };
    liveStore.setLoaded(buildLoadedState("demo", { detail, running: false, balls: [] }));
    render(<Scoreboard />);

    expect(screen.getAllByText("Upcoming").length).toBeGreaterThan(0);
    expect(screen.getByText("Match not started yet")).toBeInTheDocument();
    expect(screen.getAllByText("Yet to bat").length).toBe(2);
    expect(screen.getByLabelText("Chennai Challengers: no score")).toHaveTextContent("—");
  });

  it("shows the result when the match is complete", () => {
    const balls = [ballData(1, { runs: 4 }), ballData(2, { innings: 2, runs: 5, extras: { type: "none", runs: 0 } })];
    const detail = {
      match: { ...DEMO_MATCH, status: "live" },
      live: liveFromBalls(balls, { innings: 2, complete: true }),
    };
    liveStore.setLoaded(buildLoadedState("demo", { detail, running: false, balls }));
    render(<Scoreboard />);

    expect(screen.getAllByText("Completed").length).toBeGreaterThan(0);
    expect(screen.getByText("Mumbai Mavericks won by 10 wickets")).toBeInTheDocument();
  });

  it("shows the empty store without crashing", () => {
    liveStore.setLoaded(createLiveState());
    const { container } = render(<Scoreboard />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("M2 match listing page", () => {
  it("shows match cards from the backend match list and detail endpoints", async () => {
    seedSession(FAN);
    const balls = [ballData(1, { runs: 4 }), ballData(2, { runs: 1 })];
    mockFetch(({ url }) => {
      if (url === "/api/matches") return { matches: [DEMO_MATCH] };
      if (url === "/api/matches/demo") return { match: DEMO_MATCH, live: liveFromBalls(balls) };
      if (url === "/api/matches/demo/simulate") return { running: true };
      return { status: 404, body: { error: "Route not found" } };
    });

    renderApp(["/matches"]);
    expect(await screen.findByRole("heading", { name: "Demo Match" })).toBeInTheDocument();
    expect(screen.getByText("Chennai Challengers")).toBeInTheDocument();
    expect(screen.getByText("Mumbai Mavericks")).toBeInTheDocument();
    expect(screen.getByText("5/0")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View match" })).toHaveAttribute("href", "/matches/demo");
    expect(screen.getByRole("button", { name: "Live" })).toHaveAttribute("aria-pressed", "false");
  });

  it("shows an empty state when there are no matches", async () => {
    seedSession(FAN);
    mockFetch(() => ({ matches: [] }));
    renderApp(["/matches"]);
    expect(await screen.findByRole("heading", { name: "No matches yet" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh" })).toBeInTheDocument();
  });

  it("shows an API error with a working retry", async () => {
    seedSession(FAN);
    let calls = 0;
    mockFetch(({ url }) => {
      if (url === "/api/matches") {
        calls += 1;
        if (calls === 1) return { status: 500, body: { error: "Something went wrong" } };
        return { matches: [DEMO_MATCH] };
      }
      if (url === "/api/matches/demo") return { match: DEMO_MATCH, live: null };
      if (url === "/api/matches/demo/simulate") return { running: false };
      return { status: 404, body: {} };
    });

    renderApp(["/matches"]);
    expect(await screen.findByRole("heading", { name: "Could not load matches" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Demo Match" })).toBeInTheDocument());
  });

  it("filters matches by status through the URL", async () => {
    seedSession(FAN);
    mockFetch(({ url }) => {
      if (url === "/api/matches") return { matches: [{ ...DEMO_MATCH, status: "upcoming" }] };
      if (url === "/api/matches/demo") return { match: { ...DEMO_MATCH, status: "upcoming" }, live: null };
      if (url === "/api/matches/demo/simulate") return { running: false };
      return { status: 404, body: {} };
    });
    renderApp(["/matches?status=live"]);
    expect(await screen.findByRole("heading", { name: "No live matches" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show all matches" }));
    expect(await screen.findByRole("heading", { name: "Demo Match" })).toBeInTheDocument();
  });
});
