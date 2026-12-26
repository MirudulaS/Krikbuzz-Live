import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../../auth/context/AuthContext.jsx";
import { useLiveSelector } from "../../live-engine/hooks/useLiveConnection.js";
import {
  fetchNotifications,
  markNotificationRead,
} from "../services/notificationService.js";
import {
  ensurePreferences,
  savePreferences,
  useNotificationPreferences,
} from "../state/notificationPreferencesStore.js";
import {
  markNotificationsSeen,
  publishNotificationRead,
  subscribeFavouriteNotifications,
  subscribeNotificationReads,
} from "../state/notificationEvents.js";

export function useNotifications(matchId = null) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const connection = useLiveSelector((state) => state.connection);
  const preferences = useNotificationPreferences();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestRef = useRef(0);
  const knownIdsRef = useRef(new Set());
  const notificationsRef = useRef(notifications);
  notificationsRef.current = notifications;
  const originRef = useRef(null);
  if (!originRef.current) {
    originRef.current = `notifications-${Math.random().toString(36).slice(2)}`;
  }

  const load = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    const requestId = ++requestRef.current;
    setLoading(true);
    setError("");
    try {
      const [result] = await Promise.all([
        fetchNotifications({ matchId, limit: 50 }),
        ensurePreferences(userId).catch(() => null),
      ]);
      if (requestId !== requestRef.current) return;
      const loadedIds = result.notifications
        .map((n) => n.notificationId ?? n.id)
        .filter(Boolean);
      knownIdsRef.current = new Set(loadedIds);
      markNotificationsSeen(userId, loadedIds);
      setNotifications(result.notifications);
      setUnreadCount(result.unreadCount);
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError(err?.message || "Could not load notifications.");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [userId, matchId]);

  useEffect(() => {
    load();
  }, [load]);

  // Recover missed notifications from the server on every connect (including
  // after reconnects). The server list replaces local state, so no duplicates.
  useEffect(() => {
    if (!userId || connection !== "connected") return;
    load();
  }, [connection, userId, load]);

  // Real-time events, already filtered to this user's saved idols and de-duplicated.
  useEffect(() => {
    if (!userId) return undefined;

    return subscribeFavouriteNotifications(userId, (event) => {
      if (matchId && event.matchId !== matchId) return;
      if (knownIdsRef.current.has(event.notificationId)) return;
      knownIdsRef.current.add(event.notificationId);

      const item = {
        id: event.notificationId,
        notificationId: event.notificationId,
        matchId: event.matchId,
        playerId: event.playerId,
        playerName: event.playerName || "",
        playerRole: event.playerRole || "",
        playerTeam: event.playerTeam || "",
        eventType: event.eventType,
        title: event.title || "",
        seq: event.seq,
        timestamp: event.timestamp,
        message: event.message,
        read: false,
        createdAt: event.timestamp || new Date().toISOString(),
      };
      setNotifications((current) => [item, ...current]);
      setUnreadCount((count) => count + 1);
    });
  }, [userId, matchId]);

  // Keep the bell and the match history in sync when either marks items read.
  useEffect(() => {
    if (!userId) return undefined;

    return subscribeNotificationReads(userId, (event) => {
      if (!event || event.origin === originRef.current) return;

      if (event.type === "read") {
        if (matchId && event.matchId !== matchId) return;
        const matches = (item) =>
          item.id === event.notificationId || item.notificationId === event.notificationId;
        if (matchId) {
          const target = notificationsRef.current.find((item) => matches(item) && !item.read);
          if (!target) return;
        }
        setNotifications((current) =>
          current.map((item) => (matches(item) ? { ...item, read: true } : item)),
        );
        setUnreadCount((count) => Math.max(0, count - 1));
        return;
      }

      if (event.type === "all-read") {
        if (matchId && event.matchId && event.matchId !== matchId) return;
        if (!matchId && event.matchId) {
          const unreadForMatch = notificationsRef.current.filter(
            (item) => item.matchId === event.matchId && !item.read,
          ).length;
          setNotifications((current) =>
            current.map((item) =>
              item.matchId === event.matchId ? { ...item, read: true } : item,
            ),
          );
          if (unreadForMatch > 0) {
            setUnreadCount((count) => Math.max(0, count - unreadForMatch));
          }
          return;
        }
        setNotifications((current) => current.map((item) => ({ ...item, read: true })));
        setUnreadCount(0);
      }
    });
  }, [userId, matchId]);

  const markRead = useCallback(
    async (notificationId) => {
      const target = notifications.find(
        (n) => (n.id === notificationId || n.notificationId === notificationId) && !n.read,
      );
      try {
        await markNotificationRead(notificationId);
        setNotifications((current) =>
          current.map((n) =>
            n.id === notificationId || n.notificationId === notificationId
              ? { ...n, read: true }
              : n,
          ),
        );
        if (target) {
          setUnreadCount((count) => Math.max(0, count - 1));
          publishNotificationRead(userId, {
            type: "read",
            origin: originRef.current,
            notificationId: target.notificationId ?? target.id ?? notificationId,
            matchId: target.matchId ?? matchId,
          });
        }
      } catch {
        // Keep the list; a later refresh reconciles with the server.
      }
    },
    [notifications, userId, matchId],
  );

  const markAllRead = useCallback(async () => {
    const unread = notifications.filter((n) => !n.read);
    await Promise.allSettled(unread.map((n) => markNotificationRead(n.id)));
    setNotifications((current) => current.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    if (unread.length > 0) {
      publishNotificationRead(userId, {
        type: "all-read",
        origin: originRef.current,
        matchId,
      });
    }
  }, [notifications, userId, matchId]);

  const updatePrefs = useCallback(
    async (partial) => {
      const next = { ...preferences, ...partial };
      // Ask for browser permission only on an explicit user action.
      if (
        partial.browser === true &&
        typeof window !== "undefined" &&
        typeof window.Notification === "function"
      ) {
        if (window.Notification.permission === "default") {
          try {
            const result = await window.Notification.requestPermission();
            if (result !== "granted") next.browser = false;
          } catch {
            next.browser = false;
          }
        } else if (window.Notification.permission !== "granted") {
          next.browser = false;
        }
      }

      try {
        await savePreferences(userId, next);
      } catch {
        // The store already rolled back to the previous preferences.
      }
    },
    [preferences, userId],
  );

  return {
    notifications,
    unreadCount,
    loading,
    error,
    preferences,
    markRead,
    markAllRead,
    updatePrefs,
    refresh: load,
  };
}
