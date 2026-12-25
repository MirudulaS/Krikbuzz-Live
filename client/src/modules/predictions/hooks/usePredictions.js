import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLiveSelector } from "../../live-engine/hooks/useLiveConnection.js";
import { subscribeFeatureEvents } from "../../live-engine/services/featureEvents.js";
import {
  fetchMyPredictions,
  fetchPredictionWindow,
  submitPrediction,
} from "../services/predictionService.js";
import {
  isValidOpenWindow,
  overLabel,
  predictionForOver,
  windowKey,
} from "../utils/predictions.js";

// A small key from the live match state. It changes when the last ball moves
// to a new over, innings or cycle, so the prediction window can reload.
// Prediction data is never stored in the live match store.
function liveWindowKey(state) {
  const lastBall = state.balls.length ? state.balls[state.balls.length - 1] : null;
  const over = lastBall && Number.isInteger(lastBall.over) ? lastBall.over : -1;
  return `${state.cycle}:${state.innings}:${over}`;
}

export function usePredictions(matchId) {
  const liveKey = useLiveSelector(liveWindowKey);

  const [windowData, setWindowData] = useState(null);
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [windowError, setWindowError] = useState(null);
  const [historyError, setHistoryError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const submittingRef = useRef(false);
  const requestRef = useRef(0);

  const refresh = useCallback(() => setRefreshTick((tick) => tick + 1), []);

  // Load the open window and the user's history. Runs on mount, on every
  // refresh request, and when the live over changes.
  useEffect(() => {
    if (!matchId) return undefined;

    const controller = new AbortController();
    const requestId = ++requestRef.current;
    let active = true;

    setLoading(true);
    setWindowError(null);
    setHistoryError(null);

    const loadWindow = fetchPredictionWindow(matchId, controller.signal)
      .then((data) => {
        if (!active || requestId !== requestRef.current) return;
        setWindowData(data);
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return;
        setWindowError(err?.message || "Could not load the prediction window.");
      });

    const loadHistory = fetchMyPredictions(matchId, controller.signal)
      .then((rows) => {
        if (!active || requestId !== requestRef.current) return;
        setPredictions(rows);
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return;
        setHistoryError(err?.message || "Could not load your predictions.");
      });

    Promise.allSettled([loadWindow, loadHistory]).then(() => {
      if (active && requestId === requestRef.current) setLoading(false);
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [matchId, liveKey, refreshTick]);

  // The backend sends this event after an over is scored. The subscription is
  // removed when the panel unmounts or when the match changes.
  useEffect(() => {
    if (!matchId) return undefined;

    return subscribeFeatureEvents((event) => {
      if (event.type === "leaderboard" && event.matchId === matchId) {
        refresh();
      }
    });
  }, [matchId, refresh]);

  const open = windowData?.open ?? null;
  const openKey = open ? windowKey(open) : null;

  // A new open over needs a new pick. Old selections do not move to it.
  useEffect(() => {
    setSelected(null);
  }, [openKey]);

  const myPick = useMemo(
    () => (open ? predictionForOver(predictions, open) : null),
    [predictions, open],
  );

  const select = useCallback((bucket) => {
    setSelected(bucket);
    setNotice((current) => (current?.tone === "error" ? null : current));
  }, []);

  const submit = useCallback(
    async (bucket) => {
      if (!windowData || submittingRef.current) return;

      if (!windowData.buckets.includes(bucket)) {
        setNotice({ tone: "error", text: "Choose one of the run buckets." });
        return;
      }

      submittingRef.current = true;
      setSubmitting(true);
      setNotice(null);

      try {
        // "over" guards a stale screen. The server rejects a closed over.
        const saved = await submitPrediction(matchId, {
          bucket,
          over: windowData.open.over,
        });

        setPredictions((rows) => [saved, ...rows.filter((row) => row.id !== saved.id)]);
        setSelected(null);
        setNotice({
          tone: "success",
          text: `Prediction saved for ${overLabel(saved.over)}: ${saved.bucket} runs.`,
        });
        // Reload the counts and history so the screen matches the server.
        refresh();
      } catch (err) {
        setNotice({ tone: "error", text: err?.message || "Could not save your prediction." });

        if (err?.status === 409) {
          // Duplicate or closed over: the server may also send the new open
          // window. Refresh everything so no stale over stays on screen.
          if (isValidOpenWindow(err?.data?.open)) {
            setWindowData((current) => (current ? { ...current, open: err.data.open } : current));
          }
          refresh();
        }
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [matchId, refresh, windowData],
  );

  return {
    open,
    buckets: windowData?.buckets ?? [],
    counts: windowData?.counts ?? {},
    predictions,
    loading,
    windowError,
    historyError,
    submitting,
    selected,
    notice,
    myPick,
    select,
    submit,
    refresh,
  };
}
