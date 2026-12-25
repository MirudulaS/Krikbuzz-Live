import PredictionOptions from "./PredictionOptions.jsx";
import PredictionStatus from "./PredictionStatus.jsx";
import { inningsLabel } from "../../match-centre/utils/format.js";
import { overLabel } from "../utils/predictions.js";

export default function PredictionCard({
  open,
  buckets,
  counts,
  selected,
  onSelect,
  onSubmit,
  submitting,
  myPick,
  notice,
  refreshing,
}) {
  const locked = Boolean(myPick);
  const canSubmit = Boolean(selected) && !submitting && !locked;

  const handleSubmit = (event) => {
    event.preventDefault();
    if (canSubmit) onSubmit(selected);
  };

  let lockedText = "Your prediction is in. Points appear when this over ends.";
  if (myPick?.status === "void") lockedText = "This pick was void because the over had already started.";
  if (myPick?.status === "scored") lockedText = "This pick has been scored.";

  return (
    <div className="prediction-card">
      <div className="prediction-card__window">
        <span className="prediction-card__over">{overLabel(open.over)}</span>
        <span className="prediction-card__innings">{inningsLabel(open.innings)}</span>
        {refreshing && !locked ? (
          <span className="prediction-card__sync">Updating</span>
        ) : null}
      </div>

      {locked ? (
        <div className="prediction-card__locked" role="status">
          <p className="prediction-card__locked-title">Your pick: {myPick.bucket} runs</p>
          <p className="prediction-card__locked-text">{lockedText}</p>
          <PredictionStatus status={myPick.status} />
        </div>
      ) : (
        <form className="prediction-card__form" onSubmit={handleSubmit}>
          <PredictionOptions
            buckets={buckets}
            counts={counts}
            selected={selected}
            onSelect={onSelect}
            disabled={submitting}
          />
          <div className="prediction-card__actions">
            <button type="submit" className="btn btn--primary" disabled={!canSubmit}>
              {submitting ? "Saving pick..." : "Lock in prediction"}
            </button>
            <span className="prediction-card__hint">
              One pick per over. It locks when you submit.
            </span>
          </div>
        </form>
      )}

      {notice ? (
        <p
          className={`prediction-notice prediction-notice--${notice.tone}`}
          role={notice.tone === "error" ? "alert" : "status"}
        >
          {notice.text}
        </p>
      ) : null}
    </div>
  );
}
