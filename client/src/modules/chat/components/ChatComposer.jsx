import { useState } from "react";
import { CHAT_MAX_LENGTH } from "../utils/chatUtils.js";

export default function ChatComposer({ onSend, sending, error }) {
  const [text, setText] = useState("");

  const trimmed = text.trim();
  const tooLong = trimmed.length > CHAT_MAX_LENGTH;
  const canSend = !sending && trimmed.length > 0 && !tooLong;

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSend) return;

    try {
      const saved = await onSend(text);
      if (saved) setText("");
    } catch {
      // The hook keeps the error message and the typed text for a retry.
    }
  }

  return (
    <form className="chat-composer" onSubmit={handleSubmit}>
      <label className="sr-only" htmlFor="chat-message">
        Message
      </label>
      <textarea
        id="chat-message"
        className={`chat-composer__input${tooLong ? " chat-composer__input--invalid" : ""}`}
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={2}
        placeholder="Type a message..."
        disabled={sending}
        aria-invalid={tooLong}
        aria-describedby="chat-counter"
      />
      <div className="chat-composer__footer">
        <span
          id="chat-counter"
          className={`chat-composer__counter${tooLong ? " chat-composer__counter--over" : ""}`}
          aria-live="polite"
        >
          {text.length}/{CHAT_MAX_LENGTH}
        </span>
        {error ? (
          <span className="chat-composer__error" role="alert">
            {error}
          </span>
        ) : null}
        <button type="submit" className="btn btn--primary chat-composer__send" disabled={!canSend}>
          {sending ? "Sending..." : "Send"}
        </button>
      </div>
    </form>
  );
}
