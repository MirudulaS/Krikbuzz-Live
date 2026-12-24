
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";

import {
  renderHook,
  act,
  waitFor,
} from "@testing-library/react";

import { useLiveMatch } from "../modules/live-engine/hooks/useLiveMatch.js";
import { liveSocket } from "../modules/live-engine/services/liveSocket.js";
import { liveStore } from "../modules/live-engine/state/liveMatchStore.js";

import {
  DEMO_MATCH,
  ballData,
  liveFromBalls,
  FakeWebSocket,
} from "./helpers.jsx";

vi.mock("../modules/match-centre/services/matchService.js", () => ({
  fetchBalls: vi.fn(),
  fetchCurrentCycleBalls: vi.fn(),
  fetchMatchDetail: vi.fn(),
  fetchSimulateStatus: vi.fn(),
}));

import {
  fetchBalls,
  fetchCurrentCycleBalls,
  fetchMatchDetail,
  fetchSimulateStatus,
} from "../modules/match-centre/services/matchService.js";

function deferred() {
  let resolve;
  let reject;

  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

describe("M3 useLiveMatch recovery orchestration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    FakeWebSocket.reset();
    vi.stubGlobal("WebSocket", FakeWebSocket);

    liveSocket.disconnect(false);
    liveStore.reset();

    fetchMatchDetail.mockResolvedValue({
      match: DEMO_MATCH,
      live: liveFromBalls([]),
    });

    fetchSimulateStatus.mockResolvedValue({ running: true });
    fetchCurrentCycleBalls.mockResolvedValue([]);
    fetchBalls.mockResolvedValue([]);
  });

  afterEach(() => {
    liveSocket.disconnect(false);
    liveStore.reset();
    vi.useRealTimers();
  });

  it("loads a match and establishes one managed WebSocket connection", async () => {
    const { unmount } = renderHook(() => useLiveMatch("demo"));

    await waitFor(() => {
      expect(fetchMatchDetail).toHaveBeenCalledTimes(1);
      expect(FakeWebSocket.instances).toHaveLength(1);
    });

    expect(FakeWebSocket.last.url).toContain("matchId=demo");

    unmount();
  });

  it("queues a second recovery while the first recovery is running", async () => {
    const firstBall = ballData(1);

    fetchMatchDetail.mockResolvedValue({
      match: DEMO_MATCH,
      live: liveFromBalls([firstBall]),
    });

    fetchCurrentCycleBalls.mockResolvedValue([firstBall]);

    const firstRecovery = deferred();
    const secondRecovery = deferred();

    fetchBalls
      .mockReturnValueOnce(firstRecovery.promise)
      .mockReturnValueOnce(secondRecovery.promise);

    const { unmount } = renderHook(() => useLiveMatch("demo"));

    await waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1);
    });

    const socket = FakeWebSocket.last;
    socket.open();

    await act(async () => {
      socket.receive({
        type: "ball",
        ...ballData(3),
      });
    });

    await waitFor(() => {
      expect(fetchBalls).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      socket.receive({
        type: "ball",
        ...ballData(5),
      });
    });

    expect(fetchBalls).toHaveBeenCalledTimes(1);
    expect(fetchBalls.mock.calls[0][0]).toBe("demo");
    expect(fetchBalls.mock.calls[0][1]).toBe(1);

    await act(async () => {
      firstRecovery.resolve([
        ballData(2),
        ballData(3),
      ]);
    });

    await waitFor(() => {
      expect(fetchBalls).toHaveBeenCalledTimes(2);
    });

    expect(fetchBalls.mock.calls[1][0]).toBe("demo");
    expect(fetchBalls.mock.calls[1][1]).toBe(3);

    await act(async () => {
      secondRecovery.resolve([]);
    });

    unmount();
  });

  it("reconnects from the last contiguous sequence while recovery is pending", async () => {
    const firstBall = ballData(1);
    const secondBall = ballData(2);

    fetchMatchDetail.mockResolvedValue({
      match: DEMO_MATCH,
      live: liveFromBalls([
        firstBall,
        secondBall,
      ]),
    });

    fetchCurrentCycleBalls.mockResolvedValue([
      firstBall,
      secondBall,
    ]);

    const recovery = deferred();
    fetchBalls.mockReturnValue(recovery.promise);

    const { unmount } = renderHook(() => useLiveMatch("demo"));

    await waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1);
    });

    const firstSocket = FakeWebSocket.last;
    firstSocket.open();

    await act(async () => {
      firstSocket.receive({
        type: "ball",
        ...ballData(4),
      });
    });

    await waitFor(() => {
      expect(fetchBalls).toHaveBeenCalledTimes(1);
    });

    expect(fetchBalls.mock.calls[0][1]).toBe(2);

    vi.useFakeTimers();

    await act(async () => {
      firstSocket.serverClose();
      await vi.advanceTimersByTimeAsync(1300);
    });

    expect(FakeWebSocket.instances).toHaveLength(2);

    const secondSocket = FakeWebSocket.last;
    const reconnectUrl = new URL(secondSocket.url);

    expect(reconnectUrl.searchParams.get("matchId")).toBe("demo");
    expect(reconnectUrl.searchParams.get("since")).toBe("2");

    await act(async () => {
      recovery.resolve([
        ballData(3),
        ballData(4),
      ]);
    });

    unmount();
  });

  it("does not allow an old match recovery to overwrite the newly selected match", async () => {
    const matchABall1 = {
      ...ballData(1),
      matchId: "match-a",
    };

    const matchBBall1 = {
      ...ballData(1),
      matchId: "match-b",
    };

    fetchMatchDetail.mockImplementation(async (matchId) => ({
      match: DEMO_MATCH,
      live: liveFromBalls([
        matchId === "match-a" ? matchABall1 : matchBBall1,
      ]),
    }));

    fetchCurrentCycleBalls.mockImplementation(async (matchId) => [
      matchId === "match-a" ? matchABall1 : matchBBall1,
    ]);

    const oldRecovery = deferred();

    fetchBalls.mockReturnValue(oldRecovery.promise);

    const { rerender, unmount } = renderHook(
      ({ matchId }) => useLiveMatch(matchId),
      {
        initialProps: { matchId: "match-a" },
      },
    );

    await waitFor(() => {
      expect(liveStore.getState().matchId).toBe("match-a");
      expect(FakeWebSocket.instances).toHaveLength(1);
    });

    const matchASocket = FakeWebSocket.last;
    matchASocket.open();

    await act(async () => {
      matchASocket.receive({
        type: "ball",
        ...ballData(3),
        matchId: "match-a",
      });
    });

    await waitFor(() => {
      expect(fetchBalls).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      rerender({ matchId: "match-b" });
    });

    await waitFor(() => {
      expect(liveStore.getState().matchId).toBe("match-b");
      expect(FakeWebSocket.instances).toHaveLength(2);
    });

    await act(async () => {
      oldRecovery.resolve([
        {
          ...ballData(2),
          matchId: "match-a",
        },
        {
          ...ballData(3),
          matchId: "match-a",
        },
      ]);
    });

    expect(liveStore.getState().matchId).toBe("match-b");

    expect(
      liveStore.getState().balls.every(
        (ball) => ball.matchId === "match-b",
      ),
    ).toBe(true);

    expect(
      liveStore.getState().balls.map((ball) => ball.seq),
    ).toEqual([1]);

    unmount();
  });

  it("retries recovery after a temporary REST failure when another synced event arrives", async () => {
    const firstBall = ballData(1);
    const recoveredBall2 = ballData(2);
    const recoveredBall3 = ballData(3);

    fetchMatchDetail.mockResolvedValue({
      match: DEMO_MATCH,
      live: liveFromBalls([firstBall]),
    });

    fetchCurrentCycleBalls.mockResolvedValue([firstBall]);

    const failedRecovery = deferred();

    fetchBalls
      .mockReturnValueOnce(failedRecovery.promise)
      .mockResolvedValueOnce([
        recoveredBall2,
        recoveredBall3,
      ]);

    const { unmount } = renderHook(() => useLiveMatch("demo"));

    await waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1);
    });

    const socket = FakeWebSocket.last;
    socket.open();

    await act(async () => {
      socket.receive({
        type: "ball",
        ...recoveredBall3,
      });
    });

    await waitFor(() => {
      expect(fetchBalls).toHaveBeenCalledTimes(1);
    });

    expect(fetchBalls.mock.calls[0][1]).toBe(1);

    await act(async () => {
      failedRecovery.reject(
        new Error("Temporary recovery failure"),
      );

      await Promise.resolve();
    });

    expect(liveStore.getState().lastContiguousSeq).toBe(1);

    await act(async () => {
      socket.receive({
        type: "synced",
        matchId: "demo",
        lastSeq: 3,
      });
    });

    await waitFor(() => {
      expect(fetchBalls).toHaveBeenCalledTimes(2);
    });

    expect(fetchBalls.mock.calls[1][0]).toBe("demo");
    expect(fetchBalls.mock.calls[1][1]).toBe(1);

    await waitFor(() => {
      expect(liveStore.getState().lastContiguousSeq).toBe(3);
    });

    expect(
      liveStore.getState().balls.map((ball) => ball.seq),
    ).toEqual([1, 2, 3]);

    unmount();
  });

  it("automatically retries failed recovery after the first backoff delay", async () => {
    const firstBall = ballData(1);
    const recoveredBall2 = ballData(2);
    const recoveredBall3 = ballData(3);

    fetchMatchDetail.mockResolvedValue({
      match: DEMO_MATCH,
      live: liveFromBalls([firstBall]),
    });

    fetchCurrentCycleBalls.mockResolvedValue([firstBall]);

    const failedRecovery = deferred();

    fetchBalls
      .mockReturnValueOnce(failedRecovery.promise)
      .mockResolvedValueOnce([
        recoveredBall2,
        recoveredBall3,
      ]);

    const { unmount } = renderHook(() => useLiveMatch("demo"));

    await waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1);
    });

    const socket = FakeWebSocket.last;
    socket.open();

    vi.useFakeTimers();

    await act(async () => {
      socket.receive({
        type: "ball",
        ...recoveredBall3,
      });

      await Promise.resolve();
    });

    expect(fetchBalls).toHaveBeenCalledTimes(1);
    expect(fetchBalls.mock.calls[0][1]).toBe(1);

    await act(async () => {
      failedRecovery.reject(
        new Error("Temporary recovery failure"),
      );

      await Promise.resolve();
    });

    expect(liveStore.getState().lastContiguousSeq).toBe(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(999);
    });

    expect(fetchBalls).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });

    expect(fetchBalls).toHaveBeenCalledTimes(2);
    expect(fetchBalls.mock.calls[1][0]).toBe("demo");
    expect(fetchBalls.mock.calls[1][1]).toBe(1);

    expect(liveStore.getState().lastContiguousSeq).toBe(3);

    expect(
      liveStore.getState().balls.map((ball) => ball.seq),
    ).toEqual([1, 2, 3]);

    unmount();
  });

  it("cancels a scheduled recovery retry when the hook unmounts", async () => {
    const firstBall = ballData(1);
    const failedRecovery = deferred();

    fetchMatchDetail.mockResolvedValue({
      match: DEMO_MATCH,
      live: liveFromBalls([firstBall]),
    });

    fetchCurrentCycleBalls.mockResolvedValue([firstBall]);

    fetchBalls.mockReturnValue(failedRecovery.promise);

    const { unmount } = renderHook(() => useLiveMatch("demo"));

    await waitFor(() => {
      expect(FakeWebSocket.instances).toHaveLength(1);
    });

    const socket = FakeWebSocket.last;
    socket.open();

    vi.useFakeTimers();

    await act(async () => {
      socket.receive({
        type: "ball",
        ...ballData(3),
      });

      await Promise.resolve();
    });

    expect(fetchBalls).toHaveBeenCalledTimes(1);

    await act(async () => {
      failedRecovery.reject(
        new Error("Temporary recovery failure"),
      );

      await Promise.resolve();
    });

    expect(liveStore.getState().lastContiguousSeq).toBe(1);

    unmount();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });

    expect(fetchBalls).toHaveBeenCalledTimes(1);
  });
});
