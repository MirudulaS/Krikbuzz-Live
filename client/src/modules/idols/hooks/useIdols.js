import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../../auth/context/AuthContext.jsx";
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
      setPlayers(roster);
      setSelected(validIds);
      setSaved(validIds);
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

  const toggle = useCallback(
    (playerId) => {
      if (!playerId) return;
      if (selected.includes(playerId)) {
        setSelected(selected.filter((id) => id !== playerId));
        setNotice(null);
        return;
      }
      if (selected.length >= MAX_IDOLS) {
        setNotice({
          tone: "error",
          text: `You can follow at most ${MAX_IDOLS} players. Remove one to choose another.`,
        });
        return;
      }
      setSelected([...selected, playerId]);
      setNotice(null);
    },
    [selected],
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
    toggle,
    save,
    refresh: load,
    max: MAX_IDOLS,
  };
}
