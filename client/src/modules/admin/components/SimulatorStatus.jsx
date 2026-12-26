export default function SimulatorStatus({ dashboard }) {
  const sim = dashboard?.simulator ?? dashboard?.simulatorStatus ?? {};
  const running = Boolean(sim?.running);
  const statusLabel = running ? "Running" : "Stopped";

  return (
    <section className="card" aria-labelledby="simulator-status-title">
      <h2 className="card-title" id="simulator-status-title">Simulator status</h2>
      <p className="card-text">
        <strong>{statusLabel}</strong>
      </p>
      <dl className="admin-detail-list">
        <div>
          <dt>Last sequence</dt>
          <dd>{sim?.lastSeq ?? 0}</dd>
        </div>
        <div>
          <dt>Cycle</dt>
          <dd>{sim?.cycle ?? 1}</dd>
        </div>
        <div>
          <dt>Innings</dt>
          <dd>{sim?.innings ?? 1}</dd>
        </div>
        <div>
          <dt>Complete</dt>
          <dd>{sim?.complete ? "Yes" : "No"}</dd>
        </div>
      </dl>
    </section>
  );
}
