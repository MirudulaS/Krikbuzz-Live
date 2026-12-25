
import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchMatchDetail,
  fetchMatches,
  fetchSimulateStatus,
} from "../services/matchService.js";
import { buildMatchCard } from "../utils/matchCard.js";

const LIVE_REFRESH_INTERVAL = 5000;

export function useMatches() {
  const [state, setState] = useState({
    loading: true,
    error: null,
    matches: [],
  });

  const [reloadKey, setReloadKey] = useState(0);
  const inFlightRef = useRef(false);

  const retry = useCallback(() => {
    setReloadKey((key) => key + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setState((prev) => ({
      ...prev,
      loading: true,
      error: null,
    }));

    (async () => {
      try {
        const list = await fetchMatches(controller.signal);
        if (!active) return;

        const cards = await Promise.all(
          list.map(async (match) => {
            if (!match || typeof match.id !== "string") return null;

            try {
              const [detail, status] = await Promise.all([
                fetchMatchDetail(match.id, controller.signal),
                fetchSimulateStatus(match.id, controller.signal).catch(
                  () => null,
                ),
              ]);

              return buildMatchCard({
                match,
                detail,
                running: status?.running ?? null,
              });
            } catch (err) {
              if (controller.signal.aborted) throw err;

              return buildMatchCard({ match, detail: null });
            }
          }),
        );

        if (!active) return;

        setState({
          loading: false,
          error: null,
          matches: cards.filter(Boolean),
        });
      } catch (err) {
        if (!active || controller.signal.aborted) return;

        setState({
          loading: false,
          error: err?.message || "Could not load matches.",
          matches: [],
        });
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadKey]);

  const liveMatchIds = state.matches
    .filter((match) => match.phase === "live")
    .map((match) => match.id)
    .join(",");

  useEffect(() => {
    if (state.loading || !liveMatchIds) return;

    let active = true;
    let controller = null;

    const refreshLiveMatches = async () => {
      if (
        !active ||
        document.visibilityState === "hidden" ||
        inFlightRef.current
      ) {
        return;
      }

      inFlightRef.current = true;
      controller = new AbortController();

      try {
        const ids = liveMatchIds.split(",");

        const updates = await Promise.all(
          ids.map(async (id) => {
            try {
              const detail = await fetchMatchDetail(id, controller.signal);
              return { id, detail };
            } catch {
              return null;
            }
          }),
        );

        if (!active || controller.signal.aborted) return;

        setState((prev) => ({
          ...prev,
          matches: prev.matches.map((current) => {
            const update = updates.find((item) => item?.id === current.id);
            if (!update) return current;

            return (
              buildMatchCard({
                match: update.detail.match ?? current,
                detail: update.detail,
                running: current.running,
              }) ?? current
            );
          }),
        }));
      } finally {
        inFlightRef.current = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshLiveMatches();
      }
    };

    const intervalId = window.setInterval(
      refreshLiveMatches,
      LIVE_REFRESH_INTERVAL,
    );

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      controller?.abort();
    };
  }, [state.loading, liveMatchIds]);

  return { ...state, retry };
}