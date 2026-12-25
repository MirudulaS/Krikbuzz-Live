import { useCallback, useEffect, useRef, useState } from "react";
import { subscribeFeatureEvents } from "../../live-engine/services/featureEvents.js";
import { fetchLeaderboard, fetchMyRank } from "../services/leaderboardService.js";
import { PAGE_SIZE } from "../utils/leaderboard.js";

const INITIAL_LIST = { entries: [], pagination: null, loading: true, error: null };
const INITIAL_ME = { entry: null, loaded: false, loading: true, error: null };

// Loads one leaderboard page and the logged-in user's rank in that scope.
// A match leaderboard refreshes when the match WebSocket sends a "leaderboard"
// event. Leaderboard data is never stored in the live match store.
export function useLeaderboard({ matchId = null, page = 1, limit = PAGE_SIZE } = {}) {
  const [list, setList] = useState(INITIAL_LIST);
  const [me, setMe] = useState(INITIAL_ME);
  const [refreshTick, setRefreshTick] = useState(0);

  const listRequestRef = useRef(0);
  const meRequestRef = useRef(0);
  const listKeyRef = useRef(`${matchId ?? ""}:${page}:${limit}`);

  const refresh = useCallback(() => setRefreshTick((tick) => tick + 1), []);

  const listKey = `${matchId ?? ""}:${page}:${limit}`;

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++listRequestRef.current;
    const keyChanged = listKeyRef.current !== listKey;
    listKeyRef.current = listKey;
    let active = true;

    setList((prev) => ({
      entries: keyChanged ? [] : prev.entries,
      pagination: keyChanged ? null : prev.pagination,
      loading: true,
      error: null,
    }));

    fetchLeaderboard({ matchId, page, limit }, controller.signal)
      .then((data) => {
        if (!active || requestId !== listRequestRef.current) return;
        setList({
          entries: data.entries,
          pagination: data.pagination,
          loading: false,
          error: null,
        });
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return;
        setList((prev) => ({
          ...prev,
          loading: false,
          error: err?.message || "Could not load the leaderboard.",
        }));
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [listKey, matchId, page, limit, refreshTick]);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++meRequestRef.current;
    let active = true;

    setMe((prev) => ({ ...prev, loading: true, error: null }));

    fetchMyRank({ matchId }, controller.signal)
      .then((entry) => {
        if (!active || requestId !== meRequestRef.current) return;
        setMe({ entry, loaded: true, loading: false, error: null });
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return;
        setMe((prev) => ({
          ...prev,
          loading: false,
          error: err?.message || "Could not load your rank.",
        }));
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [matchId, refreshTick]);

  // The subscription is removed when the view unmounts or the match changes.
  useEffect(() => {
    if (!matchId) return undefined;

    return subscribeFeatureEvents((event) => {
      if (event.type === "leaderboard" && event.matchId === matchId) {
        refresh();
      }
    });
  }, [matchId, refresh]);

  return { ...list, me, refresh };
}
