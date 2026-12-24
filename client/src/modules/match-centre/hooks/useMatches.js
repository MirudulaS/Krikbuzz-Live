import { useCallback, useEffect, useState } from "react";
import { fetchMatchDetail, fetchMatches, fetchSimulateStatus } from "../services/matchService.js";
import { buildMatchCard } from "../utils/matchCard.js";

export function useMatches() {
  const [state, setState] = useState({ loading: true, error: null, matches: [] });
  const [reloadKey, setReloadKey] = useState(0);
  const retry = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setState((prev) => ({ ...prev, loading: true, error: null }));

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
                fetchSimulateStatus(match.id, controller.signal).catch(() => null),
              ]);
              return buildMatchCard({ match, detail, running: status?.running ?? null });
            } catch (err) {
              if (controller.signal.aborted) throw err;
              return buildMatchCard({ match, detail: null });
            }
          }),
        );

        if (!active) return;
        setState({ loading: false, error: null, matches: cards.filter(Boolean) });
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

  return { ...state, retry };
}
