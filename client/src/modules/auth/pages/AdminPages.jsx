import { Link } from "react-router-dom";
import { ROUTES } from "../../../shared/constants/routes.js";
import { useDocumentTitle } from "../../../shared/hooks/useDocumentTitle.js";
import { useAuth } from "../context/AuthContext.jsx";

export function AdminPage() {
  useDocumentTitle("Admin dashboard");
  const { user } = useAuth();
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Admin</p>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">Signed in as {user?.name}. This area is for administrators only.</p>
        </div>
      </header>
      <section className="card">
        <h2 className="card-title">Admin tools</h2>
        <p className="card-text">
          The full admin dashboard is planned for a later module. Match management, simulator controls and profile are
          available from the navigation.
        </p>
        <div className="button-row">
          <Link className="btn btn--primary" to={ROUTES.MATCHES}>
            Open Matches
          </Link>
          <Link className="btn btn--secondary" to={ROUTES.ADMIN_SIMULATOR}>
            Simulator controls
          </Link>
        </div>
      </section>
    </div>
  );
}

export function AdminSimulatorPage() {
  useDocumentTitle("Simulator controls");
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Admin</p>
          <h1 className="page-title">Simulator controls</h1>
          <p className="page-subtitle">Controls for the match simulator.</p>
        </div>
      </header>
      <section className="card">
        <h2 className="card-title">Coming in the admin module</h2>
        <p className="card-text">
          The simulator start and stop controls are part of the admin dashboard module. This route is protected for
          administrators, and the backend rejects non-admin requests with 403.
        </p>
        <Link className="btn btn--secondary" to={ROUTES.MATCHES}>
          Back to Matches
        </Link>
      </section>
    </div>
  );
}
