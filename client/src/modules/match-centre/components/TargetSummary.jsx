import { useLiveSelector } from "../../live-engine/hooks/useLiveConnection.js";
import { ballsRemaining, runsNeeded } from "../utils/cricketDisplay.js";

export default function TargetSummary() {
  const match = useLiveSelector((state) => state.match);
  const scores = useLiveSelector((state) => state.scores);
  const innings = useLiveSelector((state) => state.innings);
  const complete = useLiveSelector((state) => state.complete);
  const target = useLiveSelector((state) => state.target);

  if (!match) return null;
  const card = scores[innings] ?? null;
  const showTarget = innings === 2 && target !== null;
  const need = showTarget ? runsNeeded(card, target) : null;
  const balls = card ? ballsRemaining(card, match.oversPerInnings) : null;

  return (
    <div className="stat">
      <p className="stat__label">Target</p>
      <p className="stat__value tabular">{showTarget ? target : "—"}</p>
      {showTarget && !complete && need !== null && (
        <p className="stat__sub tabular">
          {need} run{need === 1 ? "" : "s"} needed from {balls} ball{balls === 1 ? "" : "s"}
        </p>
      )}
      {showTarget && complete && <p className="stat__sub">Chase finished</p>}
      {!showTarget && <p className="stat__sub">Set after the first innings</p>}
    </div>
  );
}
