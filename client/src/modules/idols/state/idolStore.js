import { useSyncExternalStore } from "react";
import { fetchIdols } from "../services/idolService.js";

// Per-user, per-match saved idol selections. The backend is the source of
// truth; this small store lets notification consumers filter match-room events
// using the current user's latest saved selections.
const entries = new Map(); // `${userId}:${matchId}` -> { ids, loaded, loading }
const listeners = new Set();
const EMPTY = [];

const keyOf = (userId, matchId) => `${userId}:${matchId}`;

function notify() {
  for (const listener of [...listeners]) listener();
}

function cleanIds(ids) {
  if (!Array.isArray(ids)) return [];
  return [...new Set(ids.filter((id) => typeof id === "string" && id.length > 0))];
}

export function setIdolIds(userId, matchId, ids) {
  if (!userId || !matchId) return;
  const next = cleanIds(ids);
  const key = keyOf(userId, matchId);
  const previous = entries.get(key);
  entries.set(key, { ids: next, loaded: true, loading: null });
  if (
    !previous ||
    !previous.loaded ||
    previous.ids.length !== next.length ||
    previous.ids.some((id, index) => id !== next[index])
  ) {
    notify();
  }
}

export function getIdolIds(userId, matchId) {
  if (!userId || !matchId) return null;
  const entry = entries.get(keyOf(userId, matchId));
  return entry?.loaded ? entry.ids : null;
}

export function ensureIdolIds(userId, matchId) {
  if (!userId || !matchId) return Promise.resolve([]);
  const key = keyOf(userId, matchId);
  let entry = entries.get(key);
  if (entry?.loaded) return Promise.resolve(entry.ids);
  if (!entry) {
    entry = { ids: [], loaded: false, loading: null };
    entries.set(key, entry);
  }
  if (!entry.loading) {
    const currentLoading = fetchIdols(matchId)
      .then((result) => {
        const ids = cleanIds(result?.playerIds);
        setIdolIds(userId, matchId, ids);
        return ids;
      })
      .catch(() => {
        const current = entries.get(key);
        if (current && !current.loaded) current.loading = null;
        return null;
      });
    entry.loading = currentLoading;
  }
  return entry.loading.then((ids) => ids ?? getIdolIds(userId, matchId) ?? []);
}

export async function isFollowingPlayer(userId, matchId, playerId) {
  if (!userId || !matchId || !playerId) return false;
  const key = keyOf(userId, matchId);
  let entry = entries.get(key);
  if (!entry?.loaded) {
    await ensureIdolIds(userId, matchId);
    entry = entries.get(key);
  }
  if (!entry?.loaded) return false;
  return entry.ids.includes(playerId);
}

export function resetIdolStore() {
  entries.clear();
  notify();
}

export function subscribeIdolStore(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = (userId, matchId) => () =>
  getIdolIds(userId, matchId) ?? EMPTY;

export function useIdolIds(userId, matchId) {
  return useSyncExternalStore(
    subscribeIdolStore,
    getSnapshot(userId, matchId),
    getSnapshot(userId, matchId),
  );
}
