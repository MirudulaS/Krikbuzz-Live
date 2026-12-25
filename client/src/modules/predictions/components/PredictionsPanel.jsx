import { usePredictions } from "../hooks/usePredictions.js";
import { ErrorState, SkeletonBlock } from "../../../shared/components/StateViews.jsx";
import PredictionCard from "./PredictionCard.jsx";
import PredictionHistory from "./PredictionHistory.jsx";

function PredictionsSkeleton() {
  return (
    <section className="card predictions" aria-label="Predictions" aria-busy="true">
      <span className="sr-only">Loading predictions</span>
      <SkeletonBlock className="skeleton--title" />
      <SkeletonBlock className="skeleton--row" />
      <div className="prediction-skeleton__options" aria-hidden="true">
        {[0, 1, 2].map((item) => (
          <span key={item} className="skeleton prediction-skeleton__option" />
        ))}
      </div>
      <SkeletonBlock className="skeleton--button" />
    </section>
  );
}

export default function PredictionsPanel({ matchId }) {
  const predictions = usePredictions(matchId);

  if (predictions.loading && !predictions.open && !predictions.windowError) {
    return <PredictionsSkeleton />;
  }

  return (
    <section className="card predictions" aria-labelledby="predictions-title">
      <header className="predictions__head">
        <p className="eyebrow">Fan call</p>
        <h2 id="predictions-title" className="card-title">
          Predict the next over
        </h2>
        <p className="card-subtitle">
          Pick how many runs the next over will score. The backend awards the points
          when the over ends.
        </p>
      </header>

      {predictions.windowError ? (
        <ErrorState
          title="Could not load predictions"
          message={predictions.windowError}
          onRetry={predictions.refresh}
        />
      ) : predictions.open ? (
        <PredictionCard
          open={predictions.open}
          buckets={predictions.buckets}
          counts={predictions.counts}
          selected={predictions.selected}
          onSelect={predictions.select}
          onSubmit={predictions.submit}
          submitting={predictions.submitting}
          myPick={predictions.myPick}
          notice={predictions.notice}
          refreshing={predictions.loading}
        />
      ) : null}

      <PredictionHistory
        predictions={predictions.predictions}
        loading={predictions.loading}
        error={predictions.historyError}
        onRetry={predictions.refresh}
      />
    </section>
  );
}
