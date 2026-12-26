import { useIdols } from "../hooks/useIdols.js";
import {
  EmptyState,
  ErrorState,
  SkeletonBlock,
} from "../../../shared/components/StateViews.jsx";

function initials(name) {
  return String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default function IdolsPanel({ matchId }) {
  const idols = useIdols(matchId);

  if (idols.loading && idols.players.length === 0 && !idols.error) {
    return (
      <section className="card idols" aria-busy="true">
        <span className="sr-only">Loading idols</span>
        <SkeletonBlock className="skeleton--title" />
        <SkeletonBlock className="skeleton--row" />
        <SkeletonBlock className="skeleton--row" />
      </section>
    );
  }

  if (idols.error) {
    return (
      <section className="card idols">
        <ErrorState title="Could not load idols" message={idols.error} onRetry={idols.refresh} />
      </section>
    );
  }

  const atLimit = idols.selected.length >= idols.max;

  return (
    <section className="card idols" aria-labelledby="idols-title">
      <header className="idols__head">
        <div className="idols__heading">
          <p className="eyebrow">My Cricket Idols</p>
          <h2 id="idols-title" className="card-title">
            Choose your favourite players
          </h2>
          <p className="card-subtitle">
            Follow up to {idols.max} players in this match. You can change your choices at any
            time; future alerts follow your latest saved idols.
          </p>
        </div>
        <div className="idols__summary" aria-live="polite">
          <span className="idols__count">
            {idols.selected.length} / {idols.max} selected
          </span>
          <span className="idols__limit-note">Max {idols.max} per match</span>
        </div>
      </header>

      {idols.players.length === 0 ? (
        <EmptyState
          title="No players available"
          message="No roster is available for this match yet."
        />
      ) : (
        <ul className="idols__list">
          {idols.players.map((player) => {
            const active = idols.selected.includes(player.id);
            const status = player.playingStatus || "playing";
            return (
              <li key={player.id} className="idols__item">
                <button
                  type="button"
                  className={`idols__player${active ? " is-active" : ""}${
                    !active && atLimit ? " is-limit" : ""
                  }`}
                  onClick={() => idols.toggle(player.id)}
                  aria-pressed={active}
                >
                  <span className="idols__player-top">
                    <span className="idols__avatar" aria-hidden="true">
                      {initials(player.name)}
                    </span>
                    <span className="idols__identity">
                      <span className="idols__name">{player.name}</span>
                      <span className="idols__meta">{player.team}</span>
                    </span>
                    <span className="idols__check" aria-hidden="true">
                      {active ? "✓" : "+"}
                    </span>
                  </span>

                  <span className="idols__tags">
                    <span className="idols__tag">{player.role}</span>
                    <span
                      className={`idols__tag${
                        status === "playing" ? "" : " idols__tag--muted"
                      }`}
                    >
                      {status.replace(/_/g, " ")}
                    </span>
                    {active ? <span className="idols__badge">Following</span> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {idols.notice ? (
        <p
          className={`idols__notice idols__notice--${idols.notice.tone}`}
          role={idols.notice.tone === "error" ? "alert" : "status"}
        >
          {idols.notice.text}
        </p>
      ) : null}

      <div className="idols__actions">
        <button
          type="button"
          className="btn btn--primary"
          onClick={idols.save}
          disabled={idols.saving || idols.players.length === 0 || !idols.dirty}
        >
          {idols.saving ? "Saving…" : "Save idols"}
        </button>
        <span className="idols__hint">
          {idols.dirty
            ? "You have unsaved changes."
            : "Your saved choices are active for new events."}
        </span>
      </div>
    </section>
  );
}
