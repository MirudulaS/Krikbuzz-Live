import IdolCharacter from "./IdolCharacter.jsx";

function formatUpdated(value) {
  if (!value) return "Awaiting update";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Awaiting update";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function formatRate(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric.toFixed(2) : "0.00";
}

// One independent performance card for one selected idol.
export default function IdolPerformanceCard({
  performance,
  animation = null,
  leaving = false,
  onOpen,
  onInteract,
}) {
  if (!performance?.player) return null;
  const { player, batting, bowling, status, recentEvents, latestUpdateAt, hasStats } = performance;
  const role = player.role || "Batter";
  const showBatting = Boolean(batting?.hasStats);
  const showBowling = Boolean(bowling?.hasStats);
  const latestEvent = recentEvents?.[0] ?? null;

  return (
    <article
      className={`idol-card${leaving ? " is-leaving" : ""}`}
      data-player-id={player.id}
      data-animation={animation || undefined}
      data-role={role}
    >
      <div className="idol-card__character-col">
        <button
          type="button"
          className="idol-card__character-btn"
          aria-label={`Play with ${player.name} character`}
          onClick={() => onInteract?.(player.id)}
        >
          <IdolCharacter
            name={player.name}
            role={role}
            team={player.team}
            animation={animation}
            size="lg"
          />
        </button>
        <span className="idol-card__status" title="Current match status">
          {status}
        </span>
      </div>

      <button
        type="button"
        className="idol-card__open"
        aria-label={`Open detailed performance for ${player.name}`}
        onClick={() => onOpen?.(player.id)}
      >
        <span className="idol-card__identity">
          <span className="idol-card__name">{player.name}</span>
          <span className="idol-card__team">
            {player.team}
            {player.role ? ` · ${player.role}` : ""}
          </span>
        </span>

        {!hasStats ? (
          <span className="idol-card__empty">
            No live statistics yet for this match. They will appear as match events are saved.
          </span>
        ) : (
          <span className="idol-card__stats-wrap">
            {showBatting ? (
              <span className="idol-card__stat-group" aria-label={`${player.name} batting statistics`}>
                <span className="idol-card__group-title">Batting</span>
                <span className="idol-card__stats">
                  <span className="idol-card__stat">
                    <span className="idol-card__stat-label">Runs</span>
                    <span className="idol-card__stat-value">{batting.runs}</span>
                  </span>
                  <span className="idol-card__stat">
                    <span className="idol-card__stat-label">Balls faced</span>
                    <span className="idol-card__stat-value">{batting.ballsFaced}</span>
                  </span>
                  <span className="idol-card__stat">
                    <span className="idol-card__stat-label">Fours</span>
                    <span className="idol-card__stat-value">{batting.fours}</span>
                  </span>
                  <span className="idol-card__stat">
                    <span className="idol-card__stat-label">Sixes</span>
                    <span className="idol-card__stat-value">{batting.sixes}</span>
                  </span>
                  <span className="idol-card__stat">
                    <span className="idol-card__stat-label">Strike rate</span>
                    <span className="idol-card__stat-value">{formatRate(batting.strikeRate)}</span>
                  </span>
                </span>
                {batting.milestone ? (
                  <span className="idol-card__milestone">{batting.milestone}</span>
                ) : null}
              </span>
            ) : null}

            {showBowling ? (
              <span className="idol-card__stat-group" aria-label={`${player.name} bowling statistics`}>
                <span className="idol-card__group-title">Bowling</span>
                <span className="idol-card__stats">
                  <span className="idol-card__stat">
                    <span className="idol-card__stat-label">Overs</span>
                    <span className="idol-card__stat-value">{bowling.overs}</span>
                  </span>
                  <span className="idol-card__stat">
                    <span className="idol-card__stat-label">Maidens</span>
                    <span className="idol-card__stat-value">{bowling.maidens}</span>
                  </span>
                  <span className="idol-card__stat">
                    <span className="idol-card__stat-label">Runs conceded</span>
                    <span className="idol-card__stat-value">{bowling.runsConceded}</span>
                  </span>
                  <span className="idol-card__stat">
                    <span className="idol-card__stat-label">Wickets</span>
                    <span className="idol-card__stat-value">{bowling.wickets}</span>
                  </span>
                  <span className="idol-card__stat">
                    <span className="idol-card__stat-label">Economy</span>
                    <span className="idol-card__stat-value">{formatRate(bowling.economy)}</span>
                  </span>
                </span>
                {performance.bowlingStatus ? (
                  <span className="idol-card__status-note">{performance.bowlingStatus}</span>
                ) : null}
              </span>
            ) : null}
          </span>
        )}

        <span className="idol-card__footer">
          <span className="idol-card__recent">
            {latestEvent ? `Latest: ${latestEvent.message}` : "No recent events yet."}
          </span>
          <span className="idol-card__updated">Updated {formatUpdated(latestUpdateAt)}</span>
        </span>
        <span className="idol-card__more">Tap for full performance</span>
      </button>
    </article>
  );
}
