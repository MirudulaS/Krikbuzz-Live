import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../../auth/context/AuthContext.jsx";
import { subscribeFeatureEvents } from "../../live-engine/services/featureEvents.js";
import { fetchIdols, fetchMatchPlayers, updateIdols } from "../services/idolService.js";
import { setIdolIds } from "../state/idolStore.js";

const MAX_IDOLS = 3;

const sameSet = (a, b) =>
  a.length === b.length && a.every((id, index) => id === b[index]);

export function useIdols(matchId) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [players, setPlayers] = useState([]);
  const [selected, setSelected] = useState([]);
  const [saved, setSaved] = useState([]);
  const [unavailablePlayers, setUnavailablePlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const requestRef = useRef(0);
  const savingRef = useRef(false);

  const load = useCallback(async () => {
    if (!matchId) return;
    const requestId = ++requestRef.current;
    setLoading(true);
    setError("");
    setNotice(null);
    try {
      const [roster, idols] = await Promise.all([
        fetchMatchPlayers(matchId),
        fetchIdols(matchId),
      ]);
      if (requestId !== requestRef.current) return;
      const rosterIds = new Set(roster.map((player) => player.id));
      const validIds = idols.playerIds.filter((id) => rosterIds.has(id));
      const unavailable = (idols.unavailablePlayers ?? []).filter(
        (player) => player && !rosterIds.has(player.id),
      );
      setPlayers(roster);
      setSelected(validIds);
      setSaved(validIds);
      setUnavailablePlayers(unavailable);
      if (userId) setIdolIds(userId, matchId, validIds);
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError(err?.message || "Could not load idols.");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [matchId, userId]);

  useEffect(() => {
    load();
  }, [load]);

  // An admin roster change arrives on the existing match WebSocket.
  useEffect(
    () =>
      subscribeFeatureEvents((event) => {
        if (event?.type === "roster_updated" && event.matchId === matchId) {
          load();
        }
      }),
    [matchId, load],
  );

  const toggle = useCallback(
    (playerId) => {
      if (!playerId) return;
      if (selected.includes(playerId)) {
        setSelected(selected.filter((id) => id !== playerId));
        setNotice(null);
        return;
      }
      const player = players.find((item) => item.id === playerId);
      if (!player || player.active === false) {
        setNotice({ tone: "error", text: "This player is not available for idol selection." });
        return;
      }
      if (selected.length >= MAX_IDOLS) {
        setNotice({
          tone: "error",
          text: `You can follow at most ${MAX_IDOLS} players. Remove one to choose another.`,
        });
        return;
      }
      if (selected.includes(playerId)) return;
      setSelected([...selected, playerId]);
      setNotice(null);
    },
    [selected, players],
  );

  const save = useCallback(async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setNotice(null);
    try {
      const result = await updateIdols(matchId, selected);
      setSelected(result.playerIds);
      setSaved(result.playerIds);
      setUnavailablePlayers(result.unavailablePlayers ?? []);
      if (userId) setIdolIds(userId, matchId, result.playerIds);
      setNotice({
        tone: "success",
        text: "Your cricket idols are saved. Future alerts follow these players.",
      });
    } catch (err) {
      setNotice({ tone: "error", text: err?.message || "Could not save idols." });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [matchId, selected, userId]);

  const dirty = !sameSet(selected, saved);

  return {
    players,
    selected,
    loading,
    saving,
    dirty,
    error,
    notice,
    unavailablePlayers,
    toggle,
    save,
    refresh: load,
    max: MAX_IDOLS,
  };
}
