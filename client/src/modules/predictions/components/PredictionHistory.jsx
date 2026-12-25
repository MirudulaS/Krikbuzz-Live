import { EmptyState, SkeletonBlock } from "../../../shared/components/StateViews.jsx";
import { inningsLabel } from "../../match-centre/utils/format.js";
import { overLabel } from "../utils/predictions.js";
import PredictionStatus from "./PredictionStatus.jsx";
import PredictionResult from "./PredictionResult.jsx";

export default function PredictionHistory({ predictions, loading, error, onRetry }) {
  return (
    <section className="prediction-history" aria-labelledby="prediction-history-title">
      <div className="prediction-history__head">
        <h3 id="prediction-history-title" className="prediction-history__title">
          Your predictions
        </h3>
        {predictions.length > 0 ? (
          <span className="prediction-history__count">
            {predictions.length} in this match
          </span>
        ) : null}
      </div>

      {loading && predictions.length === 0 ? (
        <div className="prediction-history__skeleton" aria-hidden="true">
          {[0, 1, 2].map((item) => (
            <SkeletonBlock key={item} className="skeleton--row" />
          ))}
        </div>
      ) : error ? (
        <div className="prediction-history__error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn--secondary btn--small" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : predictions.length === 0 ? (
        <EmptyState
          title="No predictions yet"
          message="Make your first call for the next over. Your picks will show here."
        />
      ) : (
        <ul className="prediction-history__list" aria-label="Prediction history">
          {predictions.map((prediction) => (
            <li key={prediction.id} className="prediction-row">
              <div className="prediction-row__pick">
                <span className="prediction-row__bucket">{prediction.bucket} runs</span>
                <span className="prediction-row__meta">
                  {overLabel(prediction.over)} · {inningsLabel(prediction.innings)}
                </span>
              </div>
              <div className="prediction-row__outcome">
                <PredictionStatus status={prediction.status} />
                <PredictionResult prediction={prediction} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
