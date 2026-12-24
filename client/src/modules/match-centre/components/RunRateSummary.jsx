import { useLiveSelector } from "../../live-engine/hooks/useLiveConnection.js";
import { requiredRunRate } from "../utils/cricketDisplay.js";

export default function RunRateSummary() {
  const match = useLiveSelector((state) => state.match);
  const scores = useLiveSelector((state) => state.scores);
  const innings = useLiveSelector((state) => state.innings);
  const complete = useLiveSelector((state) => state.complete);
  const target = useLiveSelector((state) => state.target);

  if (!match) return null;
  const card = scores[innings] ?? null;
  const rrr =
    innings === 2 && !complete && target !== null && card
      ? requiredRunRate(card, target, match.oversPerInnings)
      : null;

  return (
    <div className="stat">
      <p className="stat__label">Run rate</p>
      <p className="stat__value tabular">{card ? card.runRate.toFixed(2) : "—"}</p>
      <p className="stat__sub">Wickets: {card ? card.wickets : "—"}</p>
      {rrr !== null && (
        <p className="stat__sub">
          Required rate: <span className="tabular">{rrr.toFixed(2)}</span>
        </p>
      )}
    </div>
  );
}
