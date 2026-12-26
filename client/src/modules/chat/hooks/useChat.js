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

const MAX_RECONNECT_PAGES = 10;

export function useChat(matchId) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [loadMoreError, setLoadMoreError] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const sendingRef = useRef(false);
  const requestRef = useRef(0);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  const connection = useLiveSelector((state) => state.connection);

  const refresh = useCallback(() => setRefreshTick((tick) => tick + 1), []);

  // Initial load and manual retry.
  useEffect(() => {
    if (!matchId) return undefined;

    const controller = new AbortController();
    const requestId = ++requestRef.current;
    let active = true;

    setLoading(true);
    setError(null);
    setLoadMoreError(null);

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

      if (
        event.type === "chat_deleted" &&
        event.matchId === matchId &&
        typeof event.id === "string"
      ) {
        setMessages((prev) => prev.filter((message) => message.id !== event.id));
      }
    });
  }, [matchId]);

  // Connection/reconnect recovery: fetch newer pages until we overlap known
  // messages. mergeMessages de-duplicates by id, so recovered messages never
  // appear twice. Running on every connect also closes the gap between the
  // first REST load and the socket opening.
  useEffect(() => {
    if (!matchId || connection !== "connected") return undefined;

    let active = true;
    const knownIds = new Set(messagesRef.current.map((message) => message.id));

    async function recover() {
      let before;
      for (let page = 0; page < MAX_RECONNECT_PAGES; page += 1) {
        const rows = await fetchChatMessages(matchId, before ? { before } : {});
        if (!active) return;
        if (rows.length === 0) return;
        setMessages((prev) => mergeMessages(prev, rows));
        if (rows.some((message) => knownIds.has(message.id))) return;
        if (rows.length < CHAT_PAGE_SIZE) return;
        before = rows[0].createdAt;
      }
    }

    recover().catch(() => {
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

    setLoadingMore(true);
    setLoadMoreError(null);

    try {
      const rows = await fetchChatMessages(matchId, { before: oldest.createdAt });
      setMessages((prev) => mergeMessages(rows, prev));
      setHasMore(rows.length >= CHAT_PAGE_SIZE);
    } catch (err) {
      setLoadMoreError(err?.message || "Could not load older messages.");
    } finally {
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

  const remove = useCallback(
    async (messageId) => {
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
    },
    [matchId],
  );

  return {
    messages,
    loading,
    error,
    loadMoreError,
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
