import { useCallback, useEffect, useRef, useState } from "react";
import { useLiveSelector } from "../../live-engine/hooks/useLiveConnection.js";
import { fetchIdolPerformance } from "../services/idolService.js";

// One shared performance request for all selected idols. Live ball updates and
// reconnects only trigger a debounced refresh; the backend stays authoritative.
export function useIdolPerformance(matchId, playerIds = []) {
  const idsKey = [...new Set((playerIds ?? []).filter((id) => typeof id === "string" && id))]
    .join(",");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const requestRef = useRef(0);

  const lastSeq = useLiveSelector((state) => state.lastBallSeq);
  const cycle = useLiveSelector((state) => state.cycle);
  const complete = useLiveSelector((state) => state.complete);
  const connection = useLiveSelector((state) => state.connection);
  const trigger = `${lastSeq}:${cycle}:${complete}:${connection}`;
  const lastTriggerRef = useRef(trigger);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      const ids = idsKey ? idsKey.split(",") : [];
      if (!matchId || ids.length === 0) {
        requestRef.current += 1;
        setData(null);
        setLoading(false);
        setError("");
        return;
      }

      const requestId = ++requestRef.current;
      if (!silent) setLoading(true);
      setError("");
      try {
        const result = await fetchIdolPerformance(matchId, ids);
        if (requestId !== requestRef.current) return;
        setData(result);
      } catch (err) {
        if (requestId !== requestRef.current) return;
        setError(err?.message || "Could not load idol performance.");
      } finally {
        if (requestId === requestRef.current) setLoading(false);
      }
    },
    [matchId, idsKey],
  );

  useEffect(() => {
    load();
  }, [load]);

  // Refresh after a new ball, an innings/cycle change or a reconnect. Debounced
  // so rapid score updates make only one request.
  useEffect(() => {
    if (lastTriggerRef.current === trigger) return undefined;
    lastTriggerRef.current = trigger;
    if (!matchId || !idsKey) return undefined;
    const timer = setTimeout(() => {
      load({ silent: true });
    }, 120);
    return () => clearTimeout(timer);
  }, [trigger, matchId, idsKey, load]);

  const refresh = useCallback(() => load(), [load]);

  return {
    performance: data,
    players: data?.players ?? [],
    loading,
    error,
    refresh,
    updatedAt: data?.generatedAt ?? null,
    complete: Boolean(data?.complete),
  };
}
