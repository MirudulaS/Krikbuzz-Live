import { useLiveSelector } from "../../live-engine/hooks/useLiveConnection.js";
import LiveIndicator from "../../live-engine/components/LiveIndicator.jsx";

export default function MatchHeader() {
  const match = useLiveSelector((state) => state.match);
  if (!match) return null;
  return (
    <header className="scoreboard__header">
      <div>
        <p className="eyebrow">Match Centre</p>
        <h2 id="scoreboard-heading" className="scoreboard__title">
          {match.title}
        </h2>
        <p className="scoreboard__format">{match.oversPerInnings} overs per innings</p>
      </div>
      <LiveIndicator />
    </header>
  );
}
