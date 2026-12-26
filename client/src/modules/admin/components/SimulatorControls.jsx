export default function SimulatorControls({ running, actionLoading, onStart, onStop }) {
  return (
    <section className="card" aria-labelledby="simulator-controls-title">
      <h2 className="card-title" id="simulator-controls-title">Simulator controls</h2>
      <div className="button-row">
        <button
          type="button"
          className="btn btn--primary"
          onClick={onStart}
          disabled={actionLoading || running}
          aria-label="Start simulator"
        >
          {actionLoading && !running ? "Starting..." : "Start Simulator"}
        </button>
        <button
          type="button"
          className="btn btn--secondary"
          onClick={onStop}
          disabled={actionLoading || !running}
          aria-label="Stop simulator"
        >
          {actionLoading && running ? "Stopping..." : "Stop Simulator"}
        </button>
      </div>
    </section>
  );
}
