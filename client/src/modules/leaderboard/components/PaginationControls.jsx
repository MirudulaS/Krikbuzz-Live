export default function PaginationControls({
  page,
  totalPages,
  onPageChange,
  disabled = false,
}) {
  if (!Number.isInteger(totalPages) || totalPages <= 1) return null;

  return (
    <nav className="pagination" aria-label="Leaderboard pages">
      <button
        type="button"
        className="btn btn--secondary btn--small"
        onClick={() => onPageChange(page - 1)}
        disabled={disabled || page <= 1}
      >
        Previous
      </button>
      <span className="pagination__status" aria-live="polite">
        Page {page} of {totalPages}
      </span>
      <button
        type="button"
        className="btn btn--secondary btn--small"
        onClick={() => onPageChange(page + 1)}
        disabled={disabled || page >= totalPages}
      >
        Next
      </button>
    </nav>
  );
}
