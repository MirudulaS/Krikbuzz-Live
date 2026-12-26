
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { configureApi } from "../../../shared/services/api.js";
import { liveSocket } from "../../live-engine/services/liveSocket.js";
import { liveStore } from "../../live-engine/state/liveMatchStore.js";
import { resetIdolStore } from "../../idols/state/idolStore.js";
import { resetNotificationEvents } from "../../notifications/state/notificationEvents.js";
import { resetPreferencesStore } from "../../notifications/state/notificationPreferencesStore.js";
import * as authService from "../services/authService.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState(() => {
    const restored = authService.restoreSession();

    return {
      user: null,
      token: restored?.token ?? null,
      isLoading: Boolean(restored?.token),
      authError: null,
    };
  });

  const tokenRef = useRef(state.token);
  const mountedRef = useRef(false);

  tokenRef.current = state.token;

  const clearUserState = useCallback(() => {
    liveSocket.disconnect();
    liveStore.reset();
    resetIdolStore();
    resetNotificationEvents();
    resetPreferencesStore();
    authService.clearSession();
    tokenRef.current = null;
  }, []);

  const handleUnauthorized = useCallback(() => {
    if (!tokenRef.current) return;

    clearUserState();

    setState({
      user: null,
      token: null,
      isLoading: false,
      authError: "Your session has expired. Please log in again.",
    });
  }, [clearUserState]);

  // Configure authenticated API requests before verifying a restored session.
  useEffect(() => {
    configureApi({
      getToken: () => tokenRef.current,
      onUnauthorized: handleUnauthorized,
    });

    return () => {
      configureApi({
        getToken: () => null,
        onUnauthorized: () => {},
      });
    };
  }, [handleUnauthorized]);

  const verifySession = useCallback(async () => {
    const token = tokenRef.current;

    if (!token) return;

    setState((previous) => ({
      ...previous,
      user: null,
      isLoading: true,
      authError: null,
    }));

    try {
      const user = await authService.getCurrentUser();

      if (!mountedRef.current || tokenRef.current !== token) return;

      authService.saveSession({ token, user });

      setState({
        user,
        token,
        isLoading: false,
        authError: null,
      });
    } catch (error) {
      // A 401 already invokes handleUnauthorized through the API client.
      if (error?.status === 401) return;

      if (!mountedRef.current || tokenRef.current !== token) return;

      setState({
        user: null,
        token,
        isLoading: false,
        authError:
          error?.message ||
          "Unable to verify your session. Check your connection and try again.",
      });
    }
  }, []);

  // Verify any saved session against the backend on application startup.
  useEffect(() => {
    mountedRef.current = true;

    if (tokenRef.current) {
      verifySession();
    }

    return () => {
      mountedRef.current = false;
    };
  }, [verifySession]);

  const commitSession = useCallback(({ token, user }) => {
    authService.saveSession({ token, user });
    tokenRef.current = token;

    setState({
      user,
      token,
      isLoading: false,
      authError: null,
    });

    return user;
  }, []);

  const login = useCallback(
    async (credentials) => {
      return commitSession(await authService.login(credentials));
    },
    [commitSession],
  );

  const signup = useCallback(
    async (values) => {
      const result = await authService.signup(values);

      if (result.token && result.user) {
        commitSession(result);
        return { authenticated: true, user: result.user };
      }

      return { authenticated: false, user: null };
    },
    [commitSession],
  );

  const logout = useCallback(() => {
    clearUserState();

    setState({
      user: null,
      token: null,
      isLoading: false,
      authError: null,
    });
  }, [clearUserState]);

  const clearAuthError = useCallback(() => {
    setState((previous) =>
      previous.authError
        ? { ...previous, authError: null }
        : previous,
    );
  }, []);

  const value = useMemo(
    () => ({
      user: state.user,
      token: state.token,
      role: state.user?.role ?? null,
      isAuthenticated: Boolean(state.token && state.user),
      isLoading: state.isLoading,
      authError: state.authError,
      login,
      signup,
      logout,
      clearAuthError,
      retrySession: verifySession,
    }),
    [state, login, signup, logout, clearAuthError, verifySession],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
