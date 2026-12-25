
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, act, waitFor, cleanup } from "@testing-library/react";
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

async function renderLoadedMatch(status = "live", runs = 5) {
  fetchMatches.mockResolvedValue([
    { ...liveMatch, status },
  ]);
  fetchMatchDetail.mockResolvedValue(detailWithRuns(runs, status));
  fetchSimulateStatus.mockResolvedValue({
    running: status === "live",
  });

  render(<MatchProbe />);

  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });

  expect(
    screen.getByText(`Demo Match: ${runs} (${status})`),
  ).toBeInTheDocument();
}

describe("useMatches automatic live refresh", () => {
  it("refreshes live match details every five seconds", async () => {
    vi.useFakeTimers();

    await renderLoadedMatch();

    fetchMatchDetail.mockResolvedValue(detailWithRuns(12));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });

    expect(screen.getByText("Demo Match: 12 (live)")).toBeInTheDocument();
    expect(fetchMatchDetail).toHaveBeenCalledTimes(2);
  });

  it("does not refresh completed matches", async () => {
    vi.useFakeTimers();

    await renderLoadedMatch("completed", 10);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000);
    });

    expect(fetchMatchDetail).toHaveBeenCalledTimes(1);
  });
});
