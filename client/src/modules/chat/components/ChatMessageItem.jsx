import { formatChatTime, isCurrentUserMessage } from "../utils/chatUtils.js";

export default function ChatMessageItem({
  message,
  currentUserId,
  isAdmin,
  deleting,
  onDelete,
}) {
  const isOwn = isCurrentUserMessage(message, currentUserId);

  return (
    <li
      className={`chat-message${isOwn ? " chat-message--own" : ""}`}
      data-current={isOwn ? "true" : undefined}
    >
      <div className="chat-message__meta">
        <span className="chat-message__sender">
          <span className="chat-message__name">{message.name}</span>
          {isOwn ? <span className="chat-message__you">You</span> : null}
        </span>
        <time className="chat-message__time" dateTime={message.createdAt}>
          {formatChatTime(message.createdAt)}
        </time>
      </div>
      <p className="chat-message__text">{message.text}</p>
      {isAdmin ? (
        <button
          type="button"
          className="chat-message__delete"
          aria-label="Delete message"
          disabled={deleting}
          onClick={() => onDelete(message.id)}
        >
          {deleting ? "Deleting..." : "Delete"}
        </button>
      ) : null}
    </li>
  );
}
