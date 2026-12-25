
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, act, cleanup } from "@testing-library/react";
import { useMatches } from "../modules/match-centre/hooks/useMatches.js";

vi.mock("../modules/match-centre/services/matchService.js", () => ({
  fetchMatches: vi.fn(),
  fetchMatchDetail: vi.fn(),
  fetchSimulateStatus: vi.fn(),
}));

import {
  fetchMatches,
  fetchMatchDetail,
  fetchSimulateStatus,
} from "../modules/match-centre/services/matchService.js";

function MatchProbe() {
  const { matches, loading, error } = useMatches();

  if (loading) return <p>Loading</p>;
  if (error) return <p>{error}</p>;

  return (
    <div>
      {matches.map((match) => (
        <p key={match.id}>
          {match.title}: {match.score?.runs ?? "No score"} ({match.phase})
        </p>
      ))}
    </div>
  );
}

const liveMatch = {
  id: "demo",
  title: "Demo Match",
  teams: ["Chennai Challengers", "Mumbai Mavericks"],
  oversPerInnings: 20,
  status: "live",
};

function detailWithRuns(runs, status = "live") {
  return {
    match: { ...liveMatch, status },
    live: {
      cycle: 1,
      innings: 1,
      complete: status === "completed",
      batting: "Chennai Challengers",
      bowling: "Mumbai Mavericks",
      score: {
        runs,
        batRuns: runs,
        extraRuns: 0,
        wickets: 0,
        legalBalls: 1,
        overs: "0.1",
        runRate: runs * 6,
      },
      target: null,
      lastSeq: runs,
    },
  };
}

async function flushInitialLoad() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("useMatches automatic live refresh", () => {
it("refreshes live match details every five seconds", async () => {
    vi.useFakeTimers();

    fetchMatches.mockResolvedValue([liveMatch]);
    fetchMatchDetail.mockResolvedValue(detailWithRuns(5));
    fetchSimulateStatus.mockResolvedValue({ running: true });

    render(<MatchProbe />);
    await flushInitialLoad();

    expect(screen.getByText("Demo Match: 5 (live)")).toBeInTheDocument();

    fetchMatchDetail.mockResolvedValue(detailWithRuns(12));

    await act(async () => {
        await vi.advanceTimersByTimeAsync(5000);
    });

    expect(screen.getByText("Demo Match: 12 (live)")).toBeInTheDocument();
    expect(fetchMatchDetail).toHaveBeenCalledTimes(2);
});

  it("does not refresh completed matches", async () => {
    fetchMatches.mockResolvedValue([
      { ...liveMatch, status: "completed" },
    ]);
    fetchMatchDetail.mockResolvedValue(detailWithRuns(10, "completed"));
    fetchSimulateStatus.mockResolvedValue({ running: false });

    render(<MatchProbe />);
    await flushInitialLoad();

    expect(
      screen.getByText("Demo Match: 10 (completed)"),
    ).toBeInTheDocument();

    expect(fetchMatchDetail).toHaveBeenCalledTimes(1);
  });
});
