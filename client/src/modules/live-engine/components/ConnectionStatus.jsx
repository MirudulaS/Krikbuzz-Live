import { useLiveConnection } from "../hooks/useLiveConnection.js";

const STATES = {
  connected: { tone: "live", word: "LIVE", text: "Connected" },
  connecting: { tone: "reconnecting", word: "CONNECTING", text: "Connecting to live updates" },
  reconnecting: { tone: "reconnecting", word: "RECONNECTING", text: "Connection interrupted" },
  offline: { tone: "offline", word: "OFFLINE", text: "Live updates unavailable" },
  disconnected: { tone: "offline", word: "OFFLINE", text: "Live updates unavailable" },
  idle: { tone: "offline", word: "OFFLINE", text: "Live updates unavailable" },
};

export default function ConnectionStatus({ compact = false }) {
  const connection = useLiveConnection();
  const state = STATES[connection] ?? STATES.idle;

  return (
    <div
      className={`connection connection--${state.tone}${compact ? " connection--compact" : ""}`}
      role="status"
      aria-live="polite"
      aria-label={`Live connection: ${state.word}, ${state.text}`}
    >
      <span className="connection__mark" aria-hidden="true" />
      <span className="connection__word">{state.word}</span>
      {!compact && <span className="connection__text">{state.text}</span>}
    </div>
  );
}
