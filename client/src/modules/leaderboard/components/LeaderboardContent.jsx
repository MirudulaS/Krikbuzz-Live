import { EmptyState, ErrorState, SkeletonBlock } from "../../../shared/components/StateViews.jsx";
import LeaderboardTable from "./LeaderboardTable.jsx";
import PaginationControls from "./PaginationControls.jsx";

function LeaderboardSkeleton() {
  return (
    <div className="leaderboard-skeleton" role="status" aria-busy="true">
      <span className="sr-only">Loading leaderboard</span>
      {[0, 1, 2, 3, 4].map((item) => (
        <SkeletonBlock key={item} className="leaderboard-skeleton__row" />
      ))}
    </div>
  );
}

export default function LeaderboardContent({
  entries,
  pagination,
  loading,
  error,
  onRetry,
  onPageChange,
  meUserId,
  emptyTitle,
  emptyMessage,
  caption,
}) {
  if (loading && !pagination) return <LeaderboardSkeleton />;

  if (error) {
    return (
      <ErrorState
        title="Could not load the leaderboard"
        message={error}
        onRetry={onRetry}
      />
    );
  }

  if (!entries.length) {
    if (pagination && pagination.total > 0 && pagination.page > 1) {
      return (
        <EmptyState
          title="No fans on this page"
          message="This page is past the end of the ranking."
          action={
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => onPageChange(1)}
            >
              Go to first page
            </button>
          }
        />
      );
    }

    return <EmptyState title={emptyTitle} message={emptyMessage} />;
  }

  return (
    <div
      className="leaderboard-results"
      aria-busy={loading ? "true" : undefined}
    >
      <LeaderboardTable entries={entries} meUserId={meUserId} caption={caption} />
      <PaginationControls
        page={pagination?.page ?? 1}
        totalPages={pagination?.totalPages ?? 0}
        onPageChange={onPageChange}
        disabled={loading}
      />
    </div>
  );
}
