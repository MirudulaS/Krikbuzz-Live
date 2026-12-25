import { SkeletonBlock } from "../../../shared/components/StateViews.jsx";
import { accuracyLabel } from "../utils/leaderboard.js";

export default function CurrentUserRankCard({
  entry,
  loaded,
  loading,
  error,
  onRetry,
  scopeLabel = "overall",
}) {
  return (
    <section className="card rank-card" aria-labelledby="your-rank-title">
      <header className="rank-card__head">
        <p className="eyebrow">Your position</p>
        <h2 id="your-rank-title" className="card-title">
          Your {scopeLabel} rank
        </h2>
      </header>

      {loading && !loaded ? (
        <div className="rank-card__skeleton" role="status" aria-busy="true">
          <span className="sr-only">Loading your rank</span>
          <SkeletonBlock className="skeleton--row" />
          <SkeletonBlock className="skeleton--row" />
        </div>
      ) : error ? (
        <div className="rank-card__error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn--secondary btn--small" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : !entry ? (
        <div className="rank-card__empty">
          <div>
            <p className="rank-card__empty-title">Not ranked yet</p>
            <p className="card-subtitle">
              Your rank appears after your first prediction is scored.
            </p>
          </div>
          <dl className="rank-card__stats rank-card__stats--empty">
            <div>
              <dt>Evaluated</dt>
              <dd className="tabular">0</dd>
            </div>
            <div>
              <dt>Accuracy</dt>
              <dd className="tabular">—</dd>
            </div>
          </dl>
        </div>
      ) : (
        <div className="rank-card__body">
          <div className="rank-card__rank">
            <span className="rank-card__rank-label">Rank</span>
            <span className="rank-card__rank-value tabular">#{entry.rank}</span>
          </div>
          <dl className="rank-card__stats">
            <div>
              <dt>Points</dt>
              <dd className="tabular">{entry.points}</dd>
            </div>
            <div>
              <dt>Correct</dt>
              <dd className="tabular">{entry.correct}</dd>
            </div>
            <div>
              <dt>Evaluated</dt>
              <dd className="tabular">{entry.total}</dd>
            </div>
            <div>
              <dt>Accuracy</dt>
              <dd className="tabular">{accuracyLabel(entry)}</dd>
            </div>
          </dl>
        </div>
      )}
    </section>
  );
}
