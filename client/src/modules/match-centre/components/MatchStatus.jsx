import { useLiveSelector } from "../../live-engine/hooks/useLiveConnection.js";
import { matchPhase, phaseLabel } from "../utils/format.js";
import { matchResult } from "../utils/cricketDisplay.js";

export default function MatchStatus() {
  const match = useLiveSelector((state) => state.match);
  const scores = useLiveSelector((state) => state.scores);
  const complete = useLiveSelector((state) => state.complete);
  const running = useLiveSelector((state) => state.running);

  if (!match) return null;
  const phase = matchPhase(match, complete);
  const result = phase === "completed" ? matchResult(match, scores, true) : null;

  let text = phaseLabel(phase);
  if (phase === "live") text = running ? "Match in progress" : "Match in progress · Simulator paused";
  if (phase === "upcoming") text = "Match not started yet";
  if (result) text = result;

  return (
    <div className={`match-status match-status--${phase}`}>
      <span className={`status-pill status-pill--${phase}`}>{phaseLabel(phase)}</span>
      <p className="match-status__text" role="status" aria-live="polite">
        {text}
      </p>
    </div>
  );
}
