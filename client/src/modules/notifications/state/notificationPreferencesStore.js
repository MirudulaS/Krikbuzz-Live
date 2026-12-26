import { useSyncExternalStore } from "react";
import {
  fetchNotificationPreferences,
  updateNotificationPreferences,
} from "../services/notificationService.js";

export const DEFAULT_PREFERENCES = {
  inApp: true,
  browser: false,
  celebrations: true,
};

function normalize(prefs) {
  return {
    inApp: typeof prefs?.inApp === "boolean" ? prefs.inApp : true,
    browser: typeof prefs?.browser === "boolean" ? prefs.browser : false,
    celebrations:
      typeof prefs?.celebrations === "boolean" ? prefs.celebrations : true,
  };
}

let state = {
  userId: null,
  loaded: false,
  loading: null,
  preferences: DEFAULT_PREFERENCES,
};
const listeners = new Set();

function emit() {
  for (const listener of [...listeners]) listener();
}

function setState(next) {
  state = next;
  emit();
}

export function getPreferencesSnapshot() {
  return state;
}

export function getPreferences() {
  return state.preferences;
}

export function ensurePreferences(userId, { force = false } = {}) {
  if (!userId) return Promise.resolve(DEFAULT_PREFERENCES);
  if (state.userId === userId && state.loaded && !force) {
    return Promise.resolve(state.preferences);
  }
  if (state.userId === userId && state.loading && !force) {
    return state.loading.then(() => state.preferences);
  }

  const seed = state.userId === userId ? state.preferences : DEFAULT_PREFERENCES;
  let loading;
  loading = fetchNotificationPreferences()
    .then((prefs) => {
      if (state.userId === userId) {
        setState({
          userId,
          loaded: true,
          loading: null,
          preferences: normalize(prefs),
        });
      }
      return state.preferences;
    })
    .catch(() => {
      if (state.userId === userId) {
        setState({
          ...state,
          userId,
          loaded: true,
          loading: null,
          preferences: normalize(seed),
        });
      }
      return state.preferences;
    });

  setState({ userId, loaded: false, loading, preferences: normalize(seed) });
  return loading;
}

export function setPreferences(userId, prefs) {
  if (!userId) return;
  setState({
    userId,
    loaded: true,
    loading: null,
    preferences: normalize(prefs),
  });
}

export async function savePreferences(userId, partial) {
  if (!userId) return DEFAULT_PREFERENCES;
  const previous = state.userId === userId ? state.preferences : getPreferences();
  const next = normalize({ ...previous, ...partial });
  setState({ userId, loaded: true, loading: null, preferences: next });

  try {
    const saved = await updateNotificationPreferences(partial);
    const merged = normalize({ ...next, ...saved });
    if (state.userId === userId) {
      setState({ userId, loaded: true, loading: null, preferences: merged });
    }
    return merged;
  } catch (err) {
    if (state.userId === userId) {
      setState({ userId, loaded: true, loading: null, preferences: previous });
    }
    throw err;
  }
}

export function resetPreferencesStore() {
  setState({
    userId: null,
    loaded: false,
    loading: null,
    preferences: DEFAULT_PREFERENCES,
  });
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const snapshot = () => state;

export function useNotificationPreferences() {
  return useSyncExternalStore(subscribe, snapshot, snapshot).preferences;
}
