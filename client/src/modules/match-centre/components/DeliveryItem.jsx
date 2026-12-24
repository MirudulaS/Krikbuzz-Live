import {
  deliveryBadge,
  deliveryKind,
  deliveryLabel,
  deliveryRuns,
  extraLabel,
  wicketLabel,
} from "../../live-engine/utils/delivery.js";
import NewDeliveryHighlight from "../../live-engine/components/NewDeliveryHighlight.jsx";

export default function DeliveryItem({ ball, isNew = false }) {
  const kind = deliveryKind(ball);
  const extraType = ball.extras?.type ?? "none";
  const runs = deliveryRuns(ball);
  const badge = deliveryBadge(ball);
  const label = deliveryLabel(ball);
  const overLabel = `${ball.over}.${ball.ball}`;

  return (
    <li className={`delivery delivery--${kind}${isNew ? " delivery--new" : ""}`}>
      <div className="delivery__top">
        <span className="delivery__over tabular" title={`Over ${ball.over + 1}, ball ${ball.ball}`}>
          {overLabel}
        </span>
        <span className={`delivery__badge delivery__badge--${kind}`} aria-label={label}>
          {badge}
        </span>
        {isNew && <NewDeliveryHighlight />}
        <span className="delivery__players">
          {ball.bowler} to {ball.batter}
        </span>
      </div>
      <p className="delivery__text">{ball.commentary || "No commentary for this delivery."}</p>
      {(extraType !== "none" || ball.wicket?.kind) && (
        <p className="delivery__meta">
          {extraType !== "none" && (
            <span>
              {extraLabel(extraType)} · {ball.extras?.runs} extra run{ball.extras?.runs === 1 ? "" : "s"}
            </span>
          )}
          {ball.wicket?.kind && (
            <span>
              Wicket: {ball.wicket.playerOut} ({wicketLabel(ball.wicket.kind)})
            </span>
          )}
          {runs > 0 && <span>Total: {runs} run{runs === 1 ? "" : "s"}</span>}
        </p>
      )}
    </li>
  );
}
