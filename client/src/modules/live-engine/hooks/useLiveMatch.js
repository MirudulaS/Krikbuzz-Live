
import { useCallback, useEffect, useState } from "react";
import {
  fetchBalls,
  fetchCurrentCycleBalls,
  fetchMatchDetail,
  fetchSimulateStatus,
} from "../../match-centre/services/matchService.js";
import { liveSocket } from "../services/liveSocket.js";
import { emitFeatureEvent } from "../services/featureEvents.js";
import { buildLoadedState, liveStore } from "../state/liveMatchStore.js";

const STATUS_POLL_MS = 15000;

const RECOVERY_RETRY_DELAYS_MS = [
  1000,
  2000,
  4000,
  8000,
  16000,
  30000,
];

// Loads one match, opens the managed live connection and recovers gaps.
export function useLiveMatch(matchId) {
  const [reloadKey, setReloadKey] = useState(0);

  const retry = useCallback(
    () => setReloadKey((key) => key + 1),
    [],
  );

  useEffect(() => {
    if (!matchId) return undefined;

    const controller = new AbortController();
    let active = true;

    let recoveryRunning = false;
    let pendingRecoverySince = null;

    let recoveryRetryTimer = null;
    let recoveryRetryAttempt = 0;

    let reconciling = false;
    let reconcileAgain = false;

    liveStore.startLoading(matchId);

    function getSafeCursor() {
      const current = liveStore.getState();

      return Number.isSafeInteger(current.lastContiguousSeq) &&
        current.lastContiguousSeq >= 0
        ? current.lastContiguousSeq
        : 0;
    }

    function clearRecoveryRetry(resetAttempt = false) {
      if (recoveryRetryTimer !== null) {
        clearTimeout(recoveryRetryTimer);
        recoveryRetryTimer = null;
      }

      if (resetAttempt) {
        recoveryRetryAttempt = 0;
      }
    }

    function scheduleRecoveryRetry() {
      if (!active || recoveryRetryTimer !== null) return;

      const delayIndex = Math.min(
        recoveryRetryAttempt,
        RECOVERY_RETRY_DELAYS_MS.length - 1,
      );

      const delay = RECOVERY_RETRY_DELAYS_MS[delayIndex];

      recoveryRetryAttempt += 1;

      recoveryRetryTimer = setTimeout(() => {
        recoveryRetryTimer = null;

        if (active) {
          runRecovery(getSafeCursor());
        }
      }, delay);
    }

    async function reconcile() {
      if (!active) return;

      if (reconciling) {
        reconcileAgain = true;
        return;
      }

      reconciling = true;

      try {
        const [detail, status] = await Promise.all([
          fetchMatchDetail(matchId, controller.signal),
          fetchSimulateStatus(matchId, controller.signal).catch(
            () => null,
          ),
        ]);

        if (!active) return;

        const current = liveStore.getState();
        let cycleBalls = [];

        const liveCycle = detail?.live?.cycle;

        if (
          Number.isInteger(liveCycle) &&
          liveCycle > current.cycle &&
          Number.isSafeInteger(detail.live.lastSeq)
        ) {
          cycleBalls = await fetchCurrentCycleBalls(
            matchId,
            detail.live.lastSeq,
            liveCycle,
            controller.signal,
          );

          if (!active) return;
        }

        liveStore.applyReconcile({
          detail,
          running: status?.running,
          cycleBalls,
        });
      } catch {
        // Keep the current screen.
        // A later event or recovery attempt can reconcile again.
      } finally {
        reconciling = false;

        if (reconcileAgain && active) {
          reconcileAgain = false;
          reconcile();
        }
      }
    }

    async function runRecovery(since) {
      if (!active) return;

      const safeCursor = getSafeCursor();

      // Never request beyond the confirmed contiguous sequence.
      const requestedSince =
        Number.isSafeInteger(since) && since >= 0
          ? Math.min(since, safeCursor)
          : safeCursor;

      if (recoveryRunning) {
        pendingRecoverySince =
          pendingRecoverySince === null
            ? requestedSince
            : Math.min(
                pendingRecoverySince,
                requestedSince,
              );

        return;
      }

      // A new attempt makes any previously scheduled retry unnecessary.
      clearRecoveryRetry();

      recoveryRunning = true;

      try {
        const balls = await fetchBalls(
          matchId,
          requestedSince,
          controller.signal,
        );

        if (!active) return;

        liveStore.mergeRecovered(balls);

        await reconcile();

        if (!active) return;

        // Successful recovery resets exponential backoff.
        clearRecoveryRetry(true);
      } catch {
        // Retry temporary REST or reconciliation failures automatically.
        scheduleRecoveryRetry();
      } finally {
        recoveryRunning = false;

        if (pendingRecoverySince !== null && active) {
          pendingRecoverySince = null;

          // Recalculate the safe cursor after the previous request.
          runRecovery(getSafeCursor());
        }
      }
    }

    function handleMessage(message) {
      if (
        !active ||
        !message ||
        typeof message !== "object"
      ) {
        return;
      }

      switch (message.type) {
        case "ball": {
          if (message.matchId !== matchId) return;

          const result = liveStore.ingestBall(message);

          if (result.outcome === "gap") {
            runRecovery(getSafeCursor());
          }

          if (result.needsReconcile) {
            reconcile();
          }

          break;
        }

        case "synced": {
          if (
            message.matchId !== undefined &&
            message.matchId !== matchId
          ) {
            return;
          }

          const current = liveStore.getState();

          if (
            Number.isSafeInteger(message.lastSeq) &&
            message.lastSeq > current.lastContiguousSeq
          ) {
            runRecovery(current.lastContiguousSeq);
          }

          break;
        }

        case "commentary": {
          if (
            message.matchId === matchId &&
            Number.isSafeInteger(message.seq) &&
            typeof message.commentary === "string"
          ) {
            liveStore.updateCommentary(
              message.seq,
              message.commentary,
            );
          }

          break;
        }

        case "leaderboard": {
          // Prediction points changed. Forward the event to feature screens.
          if (message.matchId === matchId) {
            emitFeatureEvent(message);
          }

          break;
        }

        case "chat":
        case "chat_deleted": {
          // Chat updates stay on the feature channel, away from live match state.
          if (message.matchId === matchId) {
            emitFeatureEvent(message);
          }

          break;
        }

        case "notification": {
          // Favourite player alerts stay on the feature channel.
          if (message.matchId === matchId) {
            emitFeatureEvent(message);
          }

          break;
        }

        case "roster_updated": {
          // Admin roster changes refresh idol selection without a restart.
          if (message.matchId === matchId) {
            emitFeatureEvent(message);
          }

          break;
        }

        default:
          // Other feature events are outside M1-M3.
          break;
      }
    }

    async function load() {
      try {
        const [detail, status] = await Promise.all([
          fetchMatchDetail(matchId, controller.signal),
          fetchSimulateStatus(matchId, controller.signal).catch(
            () => null,
          ),
        ]);

        if (!active) return;

        const live = detail?.live;
        let balls = [];

        if (
          live &&
          Number.isSafeInteger(live.lastSeq) &&
          live.lastSeq > 0
        ) {
          balls = await fetchCurrentCycleBalls(
            matchId,
            live.lastSeq,
            live.cycle,
            controller.signal,
          );

          if (!active) return;
        }

        const loaded = buildLoadedState(matchId, {
          detail,
          running: status?.running,
          balls,
        });

        liveStore.setLoaded(loaded);

        liveSocket.connect({
          matchId,
          since: loaded.lastContiguousSeq,
          getSince: getSafeCursor,
          onMessage: handleMessage,

          onStatus: (connection) => {
            if (active) {
              liveStore.setConnection(connection);
            }
          },
        });
      } catch (err) {
        if (!active || controller.signal.aborted) return;

        liveStore.setError(
          err?.message || "Could not load this match.",
        );
      }
    }

    load();

    const poll = setInterval(async () => {
      if (!active) return;

      if (
        typeof document !== "undefined" &&
        document.hidden
      ) {
        return;
      }

      try {
        const status = await fetchSimulateStatus(
          matchId,
          controller.signal,
        );

        if (
          active &&
          typeof status?.running === "boolean"
        ) {
          liveStore.setRunning(status.running);
        }
      } catch {
        // Keep the last known simulator state.
      }
    }, STATUS_POLL_MS);

    return () => {
      active = false;

      controller.abort();
      clearInterval(poll);
      clearRecoveryRetry();

      liveSocket.disconnect();
      liveStore.reset();
    };
  }, [matchId, reloadKey]);

  return { retry };
}
