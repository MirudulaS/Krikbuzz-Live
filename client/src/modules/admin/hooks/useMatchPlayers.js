import { useCallback, useEffect, useRef, useState } from "react";
import {
  createAdminMatchPlayer,
  fetchAdminMatchPlayers,
  removeAdminMatchPlayer,
  updateAdminMatchPlayer,
} from "../services/adminApi.js";

const sortPlayers = (rows) =>
  [...rows].sort(
    (a, b) =>
      String(a.team ?? "").localeCompare(String(b.team ?? "")) ||
      String(a.name ?? "").localeCompare(String(b.name ?? "")),
  );

export function useMatchPlayers(matchId) {
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    if (!matchId) {
      setPlayers([]);
      setLoading(false);
      setError("");
      return;
    }
    const requestId = ++requestRef.current;
    setLoading(true);
    setError("");
    try {
      const data = await fetchAdminMatchPlayers(matchId);
      if (requestId !== requestRef.current) return;
      setPlayers(sortPlayers(data.players ?? []));
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError(err?.message || "Could not load the match roster.");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    setNotice(null);
    load();
  }, [load]);

  const addPlayer = useCallback(
    async (payload) => {
      if (!matchId || saving) return { ok: false };
      setSaving(true);
      setNotice(null);
      try {
        const result = await createAdminMatchPlayer(matchId, payload);
        if (result?.player) {
          setPlayers((current) =>
            sortPlayers([...current.filter((p) => p.playerId !== result.player.playerId), result.player]),
          );
        } else {
          await load();
        }
        setNotice({ tone: "success", text: result?.message || "Player added to the match roster." });
        return { ok: true, player: result?.player };
      } catch (err) {
        setNotice({ tone: "error", text: err?.message || "Could not add the player." });
        return { ok: false };
      } finally {
        setSaving(false);
      }
    },
    [matchId, saving, load],
  );

  const editPlayer = useCallback(
    async (playerId, payload) => {
      if (!matchId || saving) return { ok: false };
      setSaving(true);
      setNotice(null);
      try {
        const result = await updateAdminMatchPlayer(matchId, playerId, payload);
        if (result?.player) {
          setPlayers((current) =>
            sortPlayers(
              current.map((player) =>
                player.playerId === playerId ? { ...player, ...result.player } : player,
              ),
            ),
          );
        } else {
          await load();
        }
        setNotice({ tone: "success", text: result?.message || "Player details updated." });
        return { ok: true, player: result?.player };
      } catch (err) {
        setNotice({ tone: "error", text: err?.message || "Could not update the player." });
        return { ok: false };
      } finally {
        setSaving(false);
      }
    },
    [matchId, saving, load],
  );

  const removePlayer = useCallback(
    async (playerId) => {
      if (!matchId || saving) return { ok: false };
      setSaving(true);
      setNotice(null);
      try {
        const result = await removeAdminMatchPlayer(matchId, playerId);
        if (result?.player) {
          setPlayers((current) =>
            sortPlayers(
              current.map((player) =>
                player.playerId === playerId ? { ...player, ...result.player, active: false } : player,
              ),
            ),
          );
        } else {
          await load();
        }
        setNotice({
          tone: "success",
          text:
            result?.message ||
            "Player removed from the match roster. Historical records are preserved.",
        });
        return { ok: true };
      } catch (err) {
        setNotice({ tone: "error", text: err?.message || "Could not remove the player." });
        return { ok: false };
      } finally {
        setSaving(false);
      }
    },
    [matchId, saving, load],
  );

  return {
    players,
    loading,
    error,
    saving,
    notice,
    refresh: load,
    addPlayer,
    editPlayer,
    removePlayer,
  };
}
