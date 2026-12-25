import { useEffect, useRef } from "react";
import ChatMessageItem from "./ChatMessageItem.jsx";

export default function ChatMessageList({
  messages,
  hasMore,
  loadingMore,
  onLoadOlder,
  isAdmin,
  currentUserId,
  deletingId,
  onDelete,
}) {
  const listRef = useRef(null);
  const previousHeightRef = useRef(0);
  const previousCountRef = useRef(0);

  useEffect(() => {
    const element = listRef.current;
    if (!element) return;

    const heightChanged = element.scrollHeight - previousHeightRef.current;
    if (messages.length > previousCountRef.current && heightChanged > 0 && element.scrollTop < heightChanged) {
      element.scrollTop += heightChanged;
    }

    previousHeightRef.current = element.scrollHeight;
    previousCountRef.current = messages.length;
  }, [messages]);

  return (
    <div className="chat-messages" ref={listRef} role="log" aria-live="polite" aria-relevant="additions">
      {hasMore ? (
        <div className="chat-messages__older">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onLoadOlder}
            disabled={loadingMore}
          >
            {loadingMore ? "Loading older messages..." : "Load older messages"}
          </button>
        </div>
      ) : null}
      <ul className="chat-message-list">
        {messages.map((message) => (
          <ChatMessageItem
            key={message.id}
            message={message}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
            deleting={deletingId === message.id}
            onDelete={onDelete}
          />
        ))}
      </ul>
    </div>
  );
}
