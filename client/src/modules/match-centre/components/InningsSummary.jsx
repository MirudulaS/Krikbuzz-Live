import { useLiveSelector } from "../../live-engine/hooks/useLiveConnection.js";
import { inningsLabel } from "../utils/format.js";

export default function InningsSummary() {
  const match = useLiveSelector((state) => state.match);
  const innings = useLiveSelector((state) => state.innings);
  const complete = useLiveSelector((state) => state.complete);
  const batting = useLiveSelector((state) => state.batting);
  const bowling = useLiveSelector((state) => state.bowling);
  const striker = useLiveSelector((state) => state.striker);
  const nonStriker = useLiveSelector((state) => state.nonStriker);

  if (!match) return null;
  const atCrease = [striker, nonStriker].filter(Boolean);

  return (
    <dl className="info-grid innings-summary">
      <div>
        <dt>Current innings</dt>
        <dd>
          {inningsLabel(innings)}
          {complete ? " · complete" : ""}
        </dd>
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
        <dt>At the crease</dt>
        <dd>{atCrease.length ? atCrease.join(" & ") : "—"}</dd>
      </div>
    </dl>
  );
}
