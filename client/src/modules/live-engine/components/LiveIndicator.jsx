import { useLiveConnection, useLiveSelector } from "../hooks/useLiveConnection.js";
import { matchPhase } from "../../match-centre/utils/format.js";

// Shows whether the match is live. A connected socket alone does not mean "live":
// the match must be live, the simulator must run and the connection must be up.
export default function LiveIndicator() {
  const match = useLiveSelector((state) => state.match);
  const complete = useLiveSelector((state) => state.complete);
  const running = useLiveSelector((state) => state.running);
  const connection = useLiveConnection();

  if (!match) return null;
  const phase = matchPhase(match, complete);

  let tone = "upcoming";
  let label = "Upcoming";
  if (phase === "completed") {
    tone = "completed";
    label = "Completed";
  } else if (phase === "upcoming") {
    tone = "upcoming";
    label = "Upcoming";
  } else if (!running) {
    tone = "paused";
    label = "Live · Paused";
  } else if (connection === "connected") {
    tone = "live";
    label = "Live";
  } else if (connection === "reconnecting" || connection === "connecting") {
    tone = "waiting";
    label = "Live · Reconnecting";
  } else {
    tone = "offline";
    label = "Live · Offline";
  }

  return (
    <span className={`live-indicator live-indicator--${tone}`} role="status" aria-live="polite">
      <span className="live-indicator__mark" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
