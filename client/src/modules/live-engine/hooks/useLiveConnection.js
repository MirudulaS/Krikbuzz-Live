import { useSyncExternalStore } from "react";
import { liveStore } from "../state/liveMatchStore.js";

// Selects one stable slice of the live store. Selectors must return stable
// values (primitives or object references held in the store).
export function useLiveSelector(selector) {
  return useSyncExternalStore(
    liveStore.subscribe,
    () => selector(liveStore.getState()),
    () => selector(liveStore.getState()),
  );
}

export function useLiveConnection() {
  return useLiveSelector((state) => state.connection);
}
