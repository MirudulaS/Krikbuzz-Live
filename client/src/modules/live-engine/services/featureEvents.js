// Small event channel for feature events that arrive on the match WebSocket
// (for example "leaderboard"). Feature screens subscribe to this channel so
// their state stays separate from the live match store.
const listeners = new Set();

export function emitFeatureEvent(event) {
  if (!event || typeof event !== "object") return;

  for (const listener of [...listeners]) {
    try {
      listener(event);
    } catch {
      // One broken listener must not stop the other listeners.
    }
  }
}

export function subscribeFeatureEvents(listener) {
  if (typeof listener !== "function") return () => {};

  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}
