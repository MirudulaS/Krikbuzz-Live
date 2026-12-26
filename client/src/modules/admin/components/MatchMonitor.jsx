export default function MatchMonitor({ dashboard, matches, selectedMatchId, onSelectMatch }) {
  const match = dashboard?.match ?? dashboard?.activeMatch ?? null;
  const live = dashboard?.live ?? null;
  const sim = dashboard?.simulator ?? dashboard?.simulatorStatus ?? {};

  return (
    <section className="card" aria-labelledby="match-monitor-title">
      <div className="card-head-row">
        <h2 className="card-title" id="match-monitor-title">Match monitoring</h2>
        {matches && matches.length > 0 && (
          <label className="admin-match-select">
            <span className="sr-only">Select match</span>
            <select
              value={selectedMatchId}
              onChange={(event) => onSelectMatch?.(event.target.value)}
              aria-label="Select match"
            >
              {matches.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title || item.id}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {!match ? (
        <p className="card-text">No match selected.</p>
      ) : (
        <>
          <dl className="admin-detail-list">
            <div>
              <dt>Match ID</dt>
              <dd>{match.id}</dd>
            </div>
            <div>
              <dt>Teams</dt>
              <dd>{Array.isArray(match.teams) ? match.teams.join(" vs ") : "-"}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{match.status ?? "-"}</dd>
            </div>
            <div>
              <dt>Simulator</dt>
              <dd>{sim?.running ? "Running" : "Stopped"}</dd>
            </div>
          </dl>

          {live && (
            <dl className="admin-detail-list">
              <div>
                <dt>Current innings</dt>
                <dd>{live.innings}</dd>
              </div>
              <div>
                <dt>Batting</dt>
                <dd>{live.batting ?? "-"}</dd>
              </div>
              <div>
                <dt>Bowling</dt>
                <dd>{live.bowling ?? "-"}</dd>
              </div>
              <div>
                <dt>Score</dt>
                <dd>
                  {live.score?.runs ?? 0}/{live.score?.wickets ?? 0} ({live.score?.overs ?? "0.0"})
                </dd>
              </div>
              <div>
                <dt>Last updated</dt>
                <dd>{dashboard?.lastUpdated ? new Date(dashboard.lastUpdated).toLocaleTimeString() : "-"}</dd>
              </div>
            </dl>
          )}
        </>
      )}
    </section>
  );
}
