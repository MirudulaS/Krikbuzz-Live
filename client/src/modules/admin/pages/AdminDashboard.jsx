import { useEffect } from "react";

import { useDocumentTitle } from "../../../shared/hooks/useDocumentTitle.js";
import { useAdminDashboard } from "../hooks/useAdminDashboard.js";
import AdminStats from "../components/AdminStats.jsx";
import SimulatorStatus from "../components/SimulatorStatus.jsx";
import MatchMonitor from "../components/MatchMonitor.jsx";
import MatchPlayerManagement from "../components/MatchPlayerManagement.jsx";
import SimulatorControls from "../components/SimulatorControls.jsx";
import AdminActivity from "../components/AdminActivity.jsx";
import {
  EmptyState,
  ErrorState,
  SkeletonBlock,
} from "../../../shared/components/StateViews.jsx";

export default function AdminDashboard() {
  useDocumentTitle("Admin dashboard");

  const {
    matches,
    selectedMatchId,
    dashboard,
    loading,
    error,
    actionLoading,
    message,
    load,
    refresh,
    selectMatch,
    handleStart,
    handleStop,
  } = useAdminDashboard();

  useEffect(() => {
    load();
  }, [load]);

  const sim = dashboard?.simulator ?? dashboard?.simulatorStatus ?? {};
  const running = Boolean(sim?.running);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Admin</p>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">
            Monitor match activity and control the demo simulator.
          </p>
        </div>
        <button
          type="button"
          className="btn btn--secondary"
          onClick={refresh}
          disabled={loading}
        >
          Refresh
        </button>
      </header>

      {loading && !dashboard ? (
        <div className="admin-skeleton">
          <SkeletonBlock className="skeleton--title" />
          <SkeletonBlock className="skeleton--row" />
          <SkeletonBlock className="skeleton--row" />
        </div>
      ) : error && !dashboard ? (
        <ErrorState title="Could not load dashboard" message={error} onRetry={refresh} />
      ) : !dashboard ? (
        <EmptyState title="No data" message="Dashboard data is unavailable." />
      ) : (
        <>
          <AdminStats dashboard={dashboard} />
          <MatchMonitor
            dashboard={dashboard}
            matches={matches}
            selectedMatchId={selectedMatchId}
            onSelectMatch={selectMatch}
          />
          <MatchPlayerManagement
            matches={matches}
            matchId={selectedMatchId}
            onSelectMatch={selectMatch}
          />
          <SimulatorStatus dashboard={dashboard} />
          <SimulatorControls
            running={running}
            actionLoading={actionLoading}
            onStart={handleStart}
            onStop={handleStop}
          />
          <AdminActivity message={message || error} />
        </>
      )}
    </div>
  );
}
