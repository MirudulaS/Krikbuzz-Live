import { useState } from "react";
import { CHAT_MAX_LENGTH } from "../utils/chatUtils.js";

export default function ChatComposer({ onSend, sending, error }) {
  const [text, setText] = useState("");

  const trimmed = text.trim();
  const canSend =
    !sending && trimmed.length > 0 && trimmed.length <= CHAT_MAX_LENGTH;

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSend) return;

    try {
      await onSend(text);
      setText("");
    } catch {
      // The hook keeps the error message for display.
    }
  }

  return (
    <form className="chat-composer" onSubmit={handleSubmit}>
      <label className="sr-only" htmlFor="chat-message">
        Message
      </label>
      <textarea
        id="chat-message"
        className="chat-composer__input"
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={2}
        placeholder="Type a message..."
        disabled={sending}
      />
      <div className="chat-composer__footer">
        <span className="chat-composer__counter" aria-live="polite">
          {text.length}/{CHAT_MAX_LENGTH}
        </span>
        {error ? (
          <span className="chat-composer__error" role="alert">
            {error}
          </span>
        ) : null}
        <button type="submit" className="btn btn--primary" disabled={!canSend}>
          {sending ? "Sending..." : "Send"}
        </button>
      </div>
    </form>
  );
}
