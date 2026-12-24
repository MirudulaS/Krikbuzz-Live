import { useSearchParams } from "react-router-dom";
import { useMatches } from "../hooks/useMatches.js";
import MatchCard from "../components/MatchCard.jsx";
import {
  EmptyState,
  ErrorState,
  SkeletonBlock,
} from "../../../shared/components/StateViews.jsx";
import { filterLabel } from "../utils/format.js";
import { useDocumentTitle } from "../../../shared/hooks/useDocumentTitle.js";

const FILTERS = ["all", "live", "upcoming", "completed"];

function MatchListSkeleton() {
  return (
    <div className="match-grid" aria-hidden="true">
      {[0, 1, 2].map((item) => (
        <div key={item} className="card match-card match-card--skeleton">
          <SkeletonBlock className="skeleton--title" />
          <SkeletonBlock className="skeleton--row" />
          <SkeletonBlock className="skeleton--row" />
          <SkeletonBlock className="skeleton--button" />
        </div>
      ))}
    </div>
  );
}

export default function MatchesPage() {
  useDocumentTitle("Matches");

  const { matches, loading, error, retry } = useMatches();

  const [searchParams, setSearchParams] = useSearchParams();

  const rawFilter = searchParams.get("status") ?? "all";
  const filter = FILTERS.includes(rawFilter) ? rawFilter : "all";

  const visible =
    filter === "all"
      ? matches
      : matches.filter((match) => match.phase === filter);

  const setFilter = (value) => {
    const next = new URLSearchParams(searchParams);

    if (value === "all") {
      next.delete("status");
    } else {
      next.set("status", value);
    }

    setSearchParams(next, { replace: true });
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Match Centre</p>
          <h1 className="page-title">Matches</h1>
          <p className="page-subtitle">
            Follow every match, the full scoreboard and every delivery in real time.
          </p>
        </div>
      </header>

      <div
        className="filter-tabs"
        role="group"
        aria-label="Filter matches by status"
      >
        {FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            className={`filter-tab${filter === value ? " is-active" : ""}`}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {filterLabel(value)}
          </button>
        ))}
      </div>

      {loading && matches.length === 0 ? (
        <MatchListSkeleton />
      ) : error && matches.length === 0 ? (
        <ErrorState
          title="Could not load matches"
          message={error}
          onRetry={retry}
        />
      ) : matches.length === 0 ? (
        <EmptyState
          title="No matches yet"
          message="New matches will appear here. Try again in a moment."
          action={
            <button
              type="button"
              className="btn btn--primary"
              onClick={retry}
            >
              Refresh
            </button>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          title={`No ${filterLabel(filter).toLowerCase()} matches`}
          message="There are no matches in this state right now."
          action={
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setFilter("all")}
            >
              Show all matches
            </button>
          }
        />
      ) : (
        <div className="match-grid">
          {visible.map((match) => (
            <MatchCard key={match.id} match={match} />
          ))}
        </div>
      )}
    </div>
  );
}
