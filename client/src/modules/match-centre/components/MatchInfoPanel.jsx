import { useLiveSelector } from "../../live-engine/hooks/useLiveConnection.js";
import { inningsLabel, matchPhase, phaseLabel } from "../utils/format.js";

export default function MatchInfoPanel() {
  const match = useLiveSelector((state) => state.match);
  const running = useLiveSelector((state) => state.running);
  const complete = useLiveSelector((state) => state.complete);
  const cycle = useLiveSelector((state) => state.cycle);
  const innings = useLiveSelector((state) => state.innings);
  const batting = useLiveSelector((state) => state.batting);
  const bowling = useLiveSelector((state) => state.bowling);
  const striker = useLiveSelector((state) => state.striker);
  const nonStriker = useLiveSelector((state) => state.nonStriker);
  const target = useLiveSelector((state) => state.target);

  if (!match) return null;
  const phase = matchPhase(match, complete);
  let statusText = phaseLabel(phase);
  if (phase === "live") statusText = running ? "Live" : "Live · Simulator paused";

  return (
    <section className="card context-card" aria-labelledby="match-info-title">
      <h2 id="match-info-title" className="card-title">
        Match information
      </h2>
      <dl className="info-list">
        <div>
          <dt>Status</dt>
          <dd>{statusText}</dd>
        </div>
        <div>
          <dt>Format</dt>
          <dd>{match.oversPerInnings} overs per innings</dd>
        </div>
        <div>
          <dt>Current innings</dt>
          <dd>{inningsLabel(innings)}</dd>
        </div>
        <div>
          <dt>Batting team</dt>
          <dd>{batting || "—"}</dd>
        </div>
        <div>
          <dt>Bowling team</dt>
          <dd>{bowling || "—"}</dd>
        </div>
        <div>
          <dt>Striker</dt>
          <dd>{striker || "—"}</dd>
        </div>
        <div>
          <dt>Non-striker</dt>
          <dd>{nonStriker || "—"}</dd>
        </div>
        <div>
          <dt>Target</dt>
          <dd>{innings === 2 && target !== null ? target : "—"}</dd>
        </div>
        <div>
          <dt>Simulation cycle</dt>
          <dd>{cycle}</dd>
        </div>
      </dl>
      <p className="context-note">
        Scores are computed by the backend from saved deliveries. This page uses one managed live connection.
      </p>
    </section>
  );
}
