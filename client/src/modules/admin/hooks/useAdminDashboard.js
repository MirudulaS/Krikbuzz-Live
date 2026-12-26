import { useCallback, useState } from "react";

import {
  fetchAdminDashboard,
  fetchAdminMatches,
  startSimulator,
  stopSimulator,
} from "../services/adminApi.js";

export function useAdminDashboard() {
  const [matches, setMatches] = useState([]);
  const [selectedMatchId, setSelectedMatchId] = useState("");
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async (matchId) => {
    const id = matchId || selectedMatchId;
    setLoading(true);
    setError("");
    try {
      const [matchList, data] = await Promise.all([
        fetchAdminMatches(),
        fetchAdminDashboard(id || undefined),
      ]);
      setMatches(matchList);
      setDashboard(data);
      const resolvedId =
        id ||
        data?.match?.id ||
        data?.activeMatch?.id ||
        (matchList.length ? matchList[0].id : "");
      if (resolvedId) setSelectedMatchId(resolvedId);
    } catch (err) {
      setError(err?.message || "Could not load the admin dashboard.");
    } finally {
      setLoading(false);
    }
  }, [selectedMatchId]);

  const refresh = useCallback(() => load(selectedMatchId), [load, selectedMatchId]);

  const selectMatch = useCallback(
    (matchId) => {
      setSelectedMatchId(matchId);
      load(matchId);
    },
    [load],
  );

  const handleStart = useCallback(async () => {
    if (!selectedMatchId || actionLoading) return;
    setActionLoading(true);
    setMessage("");
    try {
      const result = await startSimulator(selectedMatchId);
      setMessage(result?.message || "Simulator started.");
      await load(selectedMatchId);
    } catch (err) {
      setMessage(err?.message || "Could not start the simulator.");
    } finally {
      setActionLoading(false);
    }
  }, [selectedMatchId, actionLoading, load]);

  const handleStop = useCallback(async () => {
    if (!selectedMatchId || actionLoading) return;
    const confirmed = window.confirm("Stop the simulator for this match?");
    if (!confirmed) return;
    setActionLoading(true);
    setMessage("");
    try {
      const result = await stopSimulator(selectedMatchId);
      setMessage(result?.message || "Simulator stopped.");
      await load(selectedMatchId);
    } catch (err) {
      setMessage(err?.message || "Could not stop the simulator.");
    } finally {
      setActionLoading(false);
    }
  }, [selectedMatchId, actionLoading, load]);

  return {
    matches,
    selectedMatchId,
    dashboard,
    loading,
    error,
    actionLoading,
    message,
    load,
    refresh,
    selectMatch,
    handleStart,
    handleStop,
  };
}
