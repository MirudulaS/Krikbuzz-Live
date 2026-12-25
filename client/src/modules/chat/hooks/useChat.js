import { useCallback, useEffect, useRef, useState } from "react";
import { useLiveSelector } from "../../live-engine/hooks/useLiveConnection.js";
import { subscribeFeatureEvents } from "../../live-engine/services/featureEvents.js";
import {
  deleteChatMessage,
  fetchChatMessages,
  sendChatMessage,
} from "../services/chatService.js";
import {
  CHAT_PAGE_SIZE,
  isChatMessage,
  mergeMessages,
  normalizeMessages,
  validateMessageText,
} from "../utils/chatUtils.js";

export function useChat(matchId) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const sendingRef = useRef(false);
  const requestRef = useRef(0);
  const loadMoreRef = useRef(false);

  const connection = useLiveSelector((state) => state.connection);
  const prevConnectionRef = useRef(connection);

  const refresh = useCallback(() => setRefreshTick((tick) => tick + 1), []);

  // Initial load and manual retry.
  useEffect(() => {
    if (!matchId) return undefined;

    const controller = new AbortController();
    const requestId = ++requestRef.current;
    let active = true;

    setLoading(true);
    setError(null);

    fetchChatMessages(matchId, {}, controller.signal)
      .then((rows) => {
        if (!active || requestId !== requestRef.current) return;
        setMessages(normalizeMessages(rows));
        setHasMore(rows.length >= CHAT_PAGE_SIZE);
        setLoading(false);
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return;
        setError(err?.message || "Could not load chat.");
        setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [matchId, refreshTick]);

  // Real-time events from the shared match WebSocket.
  useEffect(() => {
    if (!matchId) return undefined;

    return subscribeFeatureEvents((event) => {
      if (!event || typeof event !== "object") return;

      if (event.type === "chat" && event.matchId === matchId && isChatMessage(event.message)) {
        setMessages((prev) => mergeMessages(prev, [event.message]));
      }

      if (event.type === "chat_deleted" && event.matchId === matchId && typeof event.id === "string") {
        setMessages((prev) => prev.filter((message) => message.id !== event.id));
      }
    });
  }, [matchId]);

  // Reconnect recovery: fetch the latest messages without dropping older ones.
  useEffect(() => {
    const prev = prevConnectionRef.current;
    prevConnectionRef.current = connection;

    if (
      !matchId ||
      connection !== "connected" ||
      (prev !== "reconnecting" && prev !== "offline" && prev !== "disconnected")
    ) {
      return;
    }

    let active = true;
    fetchChatMessages(matchId, {}, undefined)
      .then((rows) => {
        if (!active) return;
        setMessages((prevMessages) => mergeMessages(prevMessages, rows));
      })
      .catch(() => {
        // Keep the current list; a later event can retry.
      });

    return () => {
      active = false;
    };
  }, [connection, matchId]);

  const loadOlder = useCallback(async () => {
    if (!matchId || loadingMore || !hasMore || messages.length === 0) return;

    const oldest = messages[0];
    if (!oldest) return;

    loadMoreRef.current = true;
    setLoadingMore(true);
    setError(null);

    try {
      const rows = await fetchChatMessages(matchId, { before: oldest.createdAt });
      setMessages((prev) => mergeMessages(rows, prev));
      setHasMore(rows.length >= CHAT_PAGE_SIZE);
    } catch (err) {
      setError(err?.message || "Could not load older messages.");
    } finally {
      loadMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [matchId, loadingMore, hasMore, messages]);

  const send = useCallback(
    async (text) => {
      const validation = validateMessageText(text);
      if (!validation.ok) {
        setSendError(validation.error);
        return null;
      }

      if (sendingRef.current) return null;

      sendingRef.current = true;
      setSending(true);
      setSendError(null);

      try {
        const saved = await sendChatMessage(matchId, validation.value);
        setMessages((prev) => mergeMessages(prev, [saved]));
        return saved;
      } catch (err) {
        setSendError(err?.message || "Could not send your message.");
        throw err;
      } finally {
        sendingRef.current = false;
        setSending(false);
      }
    },
    [matchId],
  );

  const remove = useCallback(async (messageId) => {
    setDeletingId(messageId);
    setSendError(null);

    try {
      await deleteChatMessage(matchId, messageId);
      setMessages((prev) => prev.filter((message) => message.id !== messageId));
    } catch (err) {
      setSendError(err?.message || "Could not delete this message.");
      throw err;
    } finally {
      setDeletingId(null);
    }
  }, [matchId]);

  return {
    messages,
    loading,
    error,
    hasMore,
    loadingMore,
    sending,
    sendError,
    deletingId,
    refresh,
    loadOlder,
    send,
    deleteMessage: remove,
  };
}
