import { useEffect, useRef, useState } from "react";
import { subscribeFavouriteNotifications } from "../../notifications/state/notificationEvents.js";
import { CHARACTER_ANIMATION_DURATIONS } from "../components/IdolCharacter.jsx";

// Per-idol live event animation state. It listens to the existing filtered
// notification channel, so duplicate socket events and old history never replay.
export function useIdolCharacterEvents(userId, matchId, playerIds = []) {
  const idsKey = (playerIds ?? []).join(",");
  const [events, setEvents] = useState({});
  const timersRef = useRef(new Map());
  const seenRef = useRef(new Set());

  useEffect(() => {
    if (!userId || !matchId) return undefined;
    const allowed = new Set(idsKey ? idsKey.split(",") : []);

    return subscribeFavouriteNotifications(userId, (event) => {
      if (!event || event.type !== "notification") return;
      if (event.matchId !== matchId) return;
      if (!allowed.has(event.playerId)) return;
      if (!event.notificationId || seenRef.current.has(event.notificationId)) return;
      seenRef.current.add(event.notificationId);
      if (seenRef.current.size > 300) {
        const oldest = seenRef.current.values().next().value;
        seenRef.current.delete(oldest);
      }

      const nonce = `${event.notificationId}:${Date.now()}`;
      setEvents((current) => ({
        ...current,
        [event.playerId]: {
          eventType: event.eventType,
          notificationId: event.notificationId,
          nonce,
        },
      }));

      const oldTimer = timersRef.current.get(event.playerId);
      if (oldTimer) clearTimeout(oldTimer);
      const duration =
        CHARACTER_ANIMATION_DURATIONS[event.eventType] ?? CHARACTER_ANIMATION_DURATIONS.four;
      const timer = setTimeout(() => {
        setEvents((current) => {
          if (current[event.playerId]?.nonce !== nonce) return current;
          const next = { ...current };
          delete next[event.playerId];
          return next;
        });
        timersRef.current.delete(event.playerId);
      }, duration);
      timersRef.current.set(event.playerId, timer);
    });
  }, [userId, matchId, idsKey]);

  useEffect(() => {
    const allowed = new Set(idsKey ? idsKey.split(",") : []);
    setEvents((current) => {
      let changed = false;
      const next = {};
      for (const [playerId, value] of Object.entries(current)) {
        if (allowed.has(playerId)) next[playerId] = value;
        else changed = true;
      }
      return changed ? next : current;
    });
    // Clear timers for players that are no longer selected.
    for (const [playerId, timer] of timersRef.current.entries()) {
      if (!allowed.has(playerId)) {
        clearTimeout(timer);
        timersRef.current.delete(playerId);
      }
    }
  }, [idsKey]);

  useEffect(
    () => () => {
      for (const timer of timersRef.current.values()) clearTimeout(timer);
      timersRef.current.clear();
    },
    [],
  );

  return events;
}
