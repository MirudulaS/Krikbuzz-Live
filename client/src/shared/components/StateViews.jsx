export function Spinner({ label = "Loading" }) {
  return <span className="spinner" role="progressbar" aria-label={label} />;
}

export function ErrorState({ title = "Something went wrong", message, onRetry, retryLabel = "Try again" }) {
  return (
    <div className="state-card state-card--error" role="alert">
      <h2 className="state-card__title">{title}</h2>
      {message && <p className="state-card__text">{message}</p>}
      {onRetry && (
        <button type="button" className="btn btn--primary" onClick={onRetry}>
          {retryLabel}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, message, action = null }) {
  return (
    <div className="state-card">
      <h2 className="state-card__title">{title}</h2>
      {message && <p className="state-card__text">{message}</p>}
      {action}
    </div>
  );
}

export function SkeletonBlock({ className = "", as: Tag = "span" }) {
  return <Tag className={`skeleton ${className}`.trim()} aria-hidden="true" />;
}
