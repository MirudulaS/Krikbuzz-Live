import { subscribeFeatureEvents } from "../../live-engine/services/featureEvents.js";
import { isFollowingPlayer } from "../../idols/state/idolStore.js";
import {
  ensurePreferences,
  getPreferences,
  getPreferencesSnapshot,
} from "./notificationPreferencesStore.js";

// One filtered, de-duplicated notification channel for the logged-in user.
// A match-room notification event names a player, not a user. Each listener
// gets it only when that player is in the user's latest saved idols, and only
// once per stable notificationId (so reconnects never celebrate twice).
const handlersByUser = new Map(); // userId -> Set(handler)
const readListeners = new Map(); // userId -> Set(handler)
const seenByUser = new Map(); // userId -> Set(notificationId)
let unsubscribeFeature = null;
const MAX_SEEN = 500;

function startFeatureSubscription() {
  if (unsubscribeFeature) return;
  unsubscribeFeature = subscribeFeatureEvents(handleFeatureEvent);
}

function stopFeatureSubscriptionIfIdle() {
  if (handlersByUser.size > 0) return;
  if (unsubscribeFeature) {
    unsubscribeFeature();
    unsubscribeFeature = null;
  }
}

function rememberOnce(userId, notificationId) {
  let seen = seenByUser.get(userId);
  if (!seen) {
    seen = new Set();
    seenByUser.set(userId, seen);
  }
  if (seen.has(notificationId)) return false;
  seen.add(notificationId);
  if (seen.size > MAX_SEEN) {
    const oldest = seen.values().next().value;
    seen.delete(oldest);
  }
  return true;
}

// Notifications already loaded from history must not be celebrated again if a
// late or replayed socket event arrives with the same stable notificationId.
export function markNotificationsSeen(userId, notificationIds) {
  if (!userId || !Array.isArray(notificationIds)) return;
  let seen = seenByUser.get(userId);
  if (!seen) {
    seen = new Set();
    seenByUser.set(userId, seen);
  }
  for (const id of notificationIds) {
    if (typeof id !== "string" || !id) continue;
    seen.add(id);
    if (seen.size > MAX_SEEN) {
      const oldest = seen.values().next().value;
      seen.delete(oldest);
    }
  }
}

function showBrowserNotification(userId, event) {
  if (typeof window === "undefined" || typeof window.Notification !== "function") {
    return;
  }
  const snapshot = getPreferencesSnapshot();
  if (snapshot.userId !== userId) return;
  if (!getPreferences().browser) return;
  if (window.Notification.permission !== "granted") return;
  try {
    new window.Notification("Krikbuzz Live", {
      body: event.message,
      tag: event.notificationId,
    });
  } catch {
    // Browser notifications are a best-effort improvement.
  }
}

async function handleFeatureEvent(event) {
  if (!event || event.type !== "notification") return;
  const { notificationId, matchId, playerId } = event;
  if (
    typeof notificationId !== "string" ||
    typeof matchId !== "string" ||
    typeof playerId !== "string"
  ) {
    return;
  }

  for (const userId of [...handlersByUser.keys()]) {
    const handlers = handlersByUser.get(userId);
    if (!handlers || handlers.size === 0) continue;

    const following = await isFollowingPlayer(userId, matchId, playerId);
    if (!following) continue;

    const currentHandlers = handlersByUser.get(userId);
    if (!currentHandlers || currentHandlers.size === 0) continue;
    if (!rememberOnce(userId, notificationId)) continue;

    for (const handler of [...currentHandlers]) {
      try {
        handler(event);
      } catch {
        // One listener must not stop the other listeners.
      }
    }

    ensurePreferences(userId)
      .then(() => showBrowserNotification(userId, event))
      .catch(() => {});
  }
}

export function subscribeFavouriteNotifications(userId, handler) {
  if (!userId || typeof handler !== "function") return () => {};
  if (!handlersByUser.has(userId)) handlersByUser.set(userId, new Set());
  const handlers = handlersByUser.get(userId);
  handlers.add(handler);
  startFeatureSubscription();

  return () => {
    handlers.delete(handler);
    if (handlers.size === 0) handlersByUser.delete(userId);
    stopFeatureSubscriptionIfIdle();
  };
}

export function subscribeNotificationReads(userId, handler) {
  if (!userId || typeof handler !== "function") return () => {};
  if (!readListeners.has(userId)) readListeners.set(userId, new Set());
  const handlers = readListeners.get(userId);
  handlers.add(handler);
  return () => {
    handlers.delete(handler);
    if (handlers.size === 0) readListeners.delete(userId);
  };
}

export function publishNotificationRead(userId, payload) {
  if (!userId || !payload) return;
  for (const handler of [...(readListeners.get(userId) ?? [])]) {
    try {
      handler(payload);
    } catch {
      // Ignore one broken listener.
    }
  }
}

export function resetNotificationEvents() {
  seenByUser.clear();
  handlersByUser.clear();
  readListeners.clear();
  if (unsubscribeFeature) {
    unsubscribeFeature();
    unsubscribeFeature = null;
  }
}
