import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../auth/context/AuthContext.jsx";
import { useIdols } from "../hooks/useIdols.js";
import { useIdolPerformance } from "../hooks/useIdolPerformance.js";
import { useIdolCharacterEvents } from "../hooks/useIdolCharacterEvents.js";
import IdolPerformanceCard from "./IdolPerformanceCard.jsx";
import IdolPerformanceModal from "./IdolPerformanceModal.jsx";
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

function placeholderPerformance(player) {
  return {
    player,
    status: "Selected",
    battingStatus: "",
    bowlingStatus: "",
    batting: { hasStats: false, runs: 0, ballsFaced: 0, fours: 0, sixes: 0, strikeRate: 0, milestone: null },
    bowling: { hasStats: false, overs: "0.0", maidens: 0, runsConceded: 0, wickets: 0, economy: 0 },
    recentEvents: [],
    latestUpdateAt: null,
    hasStats: false,
    matchComplete: false,
  };
}

function PerformanceSkeleton({ count = 2 }) {
  return (
    <div className="idols__performance-skeleton" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div className="idol-card idol-card--skeleton" key={index}>
          <SkeletonBlock className="skeleton--row" />
          <SkeletonBlock className="skeleton--row" />
        </div>
      ))}
    </div>
  );
}

export default function IdolsPanel({ matchId }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const idols = useIdols(matchId);
  const performance = useIdolPerformance(matchId, idols.selected);
  const characterEvents = useIdolCharacterEvents(userId, matchId, idols.selected);

  const [detailPlayerId, setDetailPlayerId] = useState(null);
  const [greetingId, setGreetingId] = useState(null);
  const [reactingId, setReactingId] = useState(null);
  const [departing, setDeparting] = useState(null);
  const timersRef = useRef(new Map());

  const clearTimer = (key) => {
    const timer = timersRef.current.get(key);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(key);
    }
  };

  useEffect(
    () => () => {
      for (const timer of timersRef.current.values()) clearTimeout(timer);
      timersRef.current.clear();
    },
    [],
  );

  useEffect(() => {
    if (detailPlayerId && !idols.selected.includes(detailPlayerId)) {
      setDetailPlayerId(null);
    }
  }, [detailPlayerId, idols.selected]);

  const performanceById = useMemo(
    () => new Map(performance.players.map((item) => [item.player.id, item])),
    [performance.players],
  );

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

  const handleToggle = (playerId) => {
    const removing = idols.selected.includes(playerId);
    if (removing) {
      const player = idols.players.find((item) => item.id === playerId);
      const previous = performanceById.get(playerId) ?? (player ? placeholderPerformance(player) : null);
      if (previous) {
        setDeparting(previous);
        clearTimer("departing");
        timersRef.current.set(
          "departing",
          setTimeout(() => {
            setDeparting(null);
            timersRef.current.delete("departing");
          }, 650),
        );
      }
      if (detailPlayerId === playerId) setDetailPlayerId(null);
    } else {
      setGreetingId(playerId);
      clearTimer("greeting");
      timersRef.current.set(
        "greeting",
        setTimeout(() => {
          setGreetingId(null);
          timersRef.current.delete("greeting");
        }, 900),
      );
    }
    idols.toggle(playerId);
  };

  const handleCharacterInteract = (playerId) => {
    setReactingId(playerId);
    clearTimer(`react-${playerId}`);
    timersRef.current.set(
      `react-${playerId}`,
      setTimeout(() => {
        setReactingId((current) => (current === playerId ? null : current));
        timersRef.current.delete(`react-${playerId}`);
      }, 950),
    );
  };

  const shownCards = idols.selected
    .map((id) => performanceById.get(id))
    .filter(Boolean);

  const leavingList =
    departing && !shownCards.some((item) => item.player.id === departing.player.id)
      ? [departing]
      : [];

  const detailPerformance = detailPlayerId
    ? performanceById.get(detailPlayerId) ?? null
    : null;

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

      {idols.unavailablePlayers.length > 0 ? (
        <div className="idols__unavailable" role="alert">
          <strong>No longer available for tracking:</strong>{" "}
          {idols.unavailablePlayers.map((player) => player.name).join(", ")}. This player was removed
          from the match roster. Choose another player to keep following the match.
        </div>
      ) : null}

      <section className="idols__performance" aria-labelledby="idol-performance-title">
        <div className="idols__performance-head">
          <div>
            <h3 id="idol-performance-title" className="idols__performance-title">
              Live idol performance
            </h3>
            <p className="idols__performance-sub">
              Each selected idol has an independent card. Tap a card for full details.
            </p>
          </div>
          {idols.selected.length > 0 ? (
            <span className="idols__performance-count">{idols.selected.length} active</span>
          ) : null}
        </div>

        {idols.selected.length === 0 ? (
          <p className="idols__performance-empty">
            Select your favourite players below to see their live performance characters and
            statistics.
          </p>
        ) : performance.error && shownCards.length === 0 ? (
          <div className="idols__performance-error" role="alert">
            <p>{performance.error}</p>
            <button
              type="button"
              className="btn btn--secondary btn--small"
              onClick={performance.refresh}
            >
              Try again
            </button>
          </div>
        ) : performance.loading && performance.players.length === 0 ? (
          <PerformanceSkeleton count={idols.selected.length} />
        ) : shownCards.length === 0 && leavingList.length === 0 ? (
          <p className="idols__performance-empty">
            Live performance will appear once match statistics are available for the selected
            idols.
          </p>
        ) : (
          <>
            {performance.error ? (
              <p className="idols__performance-inline-error" role="alert">
                {performance.error}
              </p>
            ) : null}
            <div className="idols__cards" aria-live="polite">
              {shownCards.map((item) => {
                const id = item.player.id;
                const event = characterEvents[id];
                const animation =
                  event?.eventType ||
                  (reactingId === id ? "wave" : null) ||
                  (greetingId === id ? "select" : null) ||
                  (item.matchComplete ? "match_completed" : null);
                return (
                  <IdolPerformanceCard
                    key={id}
                    performance={item}
                    animation={animation}
                    onOpen={setDetailPlayerId}
                    onInteract={handleCharacterInteract}
                  />
                );
              })}
              {leavingList.map((item) => (
                <IdolPerformanceCard
                  key={`leaving-${item.player.id}`}
                  performance={item}
                  animation="goodbye"
                  leaving
                />
              ))}
            </div>
          </>
        )}
      </section>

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
                  onClick={() => handleToggle(player.id)}
                  aria-pressed={active}
                  data-idol-player-id={player.id}
                >
                  <span className="idols__player-top">
                    <span className="idols__avatar" aria-hidden="true">
                      {player.imageUrl ? (
                        <img src={player.imageUrl} alt="" className="idols__avatar-img" />
                      ) : (
                        initials(player.name)
                      )}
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

      {detailPerformance ? (
        <IdolPerformanceModal
          matchId={matchId}
          performance={detailPerformance}
          onClose={() => setDetailPlayerId(null)}
        />
      ) : null}
    </section>
  );
}
