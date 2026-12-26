import { useEffect, useRef, useState } from "react";
import IdolCharacter from "./IdolCharacter.jsx";
import { useNotifications } from "../../notifications/hooks/useNotifications.js";

function formatTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatRate(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric.toFixed(2) : "0.00";
}

export default function IdolPerformanceModal({ matchId, performance, onClose }) {
  const notifications = useNotifications(matchId);
  const closeRef = useRef(null);
  const [reacting, setReacting] = useState(false);
  const reactionTimer = useRef(null);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKeyDown);
    closeRef.current?.focus?.();
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(
    () => () => {
      if (reactionTimer.current) clearTimeout(reactionTimer.current);
    },
    [],
  );

  if (!performance?.player) return null;
  const { player, batting, bowling, status, recentEvents = [], latestUpdateAt, hasStats } = performance;
  const showBatting = Boolean(batting?.hasStats);
  const showBowling = Boolean(bowling?.hasStats);
  const playerNotifications = notifications.notifications
    .filter((item) => item.playerId === player.id)
    .slice(0, 8);
  const titleId = `idol-modal-title-${player.id}`;

  const triggerReaction = () => {
    setReacting(true);
    if (reactionTimer.current) clearTimeout(reactionTimer.current);
    reactionTimer.current = setTimeout(() => setReacting(false), 950);
  };

  return (
    <div
      className="idol-modal__backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className="idol-modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <button
          ref={closeRef}
          type="button"
          className="idol-modal__close"
          aria-label="Close performance details"
          onClick={onClose}
        >
          ×
        </button>

        <header className="idol-modal__head">
          <div className="idol-modal__character">
            <button
              type="button"
              className="idol-modal__character-btn"
              aria-label={`Play with ${player.name} character`}
              onClick={triggerReaction}
            >
              <IdolCharacter
                name={player.name}
                role={player.role}
                team={player.team}
                animation={reacting ? "wave" : "select"}
                size="xl"
              />
            </button>
          </div>
          <div className="idol-modal__identity">
            <p className="eyebrow">Idol performance</p>
            <h3 id={titleId} className="idol-modal__name">
              {player.name}
            </h3>
            <p className="idol-modal__team">
              {player.team} · {player.role}
            </p>
            <span className="idol-card__status">{status}</span>
          </div>
        </header>

        <div className="idol-modal__body">
          {!hasStats ? (
            <p className="idol-modal__empty">
              No live statistics yet for this match. They will appear as events are saved.
            </p>
          ) : (
            <div className="idol-modal__stats-grid">
              {showBatting ? (
                <section className="idol-modal__stat-section" aria-label="Batting details">
                  <h4>Batting</h4>
                  <dl>
                    <div><dt>Runs</dt><dd>{batting.runs}</dd></div>
                    <div><dt>Balls faced</dt><dd>{batting.ballsFaced}</dd></div>
                    <div><dt>Fours</dt><dd>{batting.fours}</dd></div>
                    <div><dt>Sixes</dt><dd>{batting.sixes}</dd></div>
                    <div><dt>Strike rate</dt><dd>{formatRate(batting.strikeRate)}</dd></div>
                    <div><dt>Status</dt><dd>{performance.battingStatus}</dd></div>
                    {batting.milestone ? (
                      <div><dt>Milestone</dt><dd>{batting.milestone}</dd></div>
                    ) : null}
                  </dl>
                </section>
              ) : null}

              {showBowling ? (
                <section className="idol-modal__stat-section" aria-label="Bowling details">
                  <h4>Bowling</h4>
                  <dl>
                    <div><dt>Overs</dt><dd>{bowling.overs}</dd></div>
                    <div><dt>Maidens</dt><dd>{bowling.maidens}</dd></div>
                    <div><dt>Runs conceded</dt><dd>{bowling.runsConceded}</dd></div>
                    <div><dt>Wickets</dt><dd>{bowling.wickets}</dd></div>
                    <div><dt>Economy</dt><dd>{formatRate(bowling.economy)}</dd></div>
                    <div><dt>Status</dt><dd>{performance.bowlingStatus}</dd></div>
                  </dl>
                </section>
              ) : null}
            </div>
          )}

          <section className="idol-modal__section" aria-label="Recent events">
            <h4>Recent events</h4>
            {recentEvents.length === 0 ? (
              <p className="idol-modal__empty">No recent events for this idol yet.</p>
            ) : (
              <ul className="idol-modal__events">
                {recentEvents.map((event) => (
                  <li key={`${event.seq}-${event.eventType}`}>
                    <span className="idol-modal__event-label">{event.label}</span>
                    <span className="idol-modal__event-text">{event.message}</span>
                    <span className="idol-modal__event-meta">Ball {event.seq}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="idol-modal__section" aria-label="Player notifications">
            <h4>Player notifications</h4>
            {notifications.loading && playerNotifications.length === 0 ? (
              <p className="idol-modal__empty">Loading notifications…</p>
            ) : playerNotifications.length === 0 ? (
              <p className="idol-modal__empty">No player-specific alerts yet.</p>
            ) : (
              <ul className="idol-modal__notifications">
                {playerNotifications.map((item) => (
                  <li key={item.notificationId || item.id}>
                    <span className="idol-modal__notification-title">
                      {item.title || item.eventType.replace(/_/g, " ")}
                    </span>
                    <span className="idol-modal__notification-text">{item.message}</span>
                    <time dateTime={item.timestamp}>{formatTime(item.timestamp)}</time>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <p className="idol-modal__updated">
            Latest performance update: {latestUpdateAt ? new Date(latestUpdateAt).toLocaleString() : "Awaiting update"}
          </p>
        </div>
      </div>
    </div>
  );
}
