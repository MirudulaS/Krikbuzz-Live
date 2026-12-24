import { useAuth } from "../context/AuthContext.jsx";
import { useDocumentTitle } from "../../../shared/hooks/useDocumentTitle.js";
import { ROLES } from "../../../shared/constants/routes.js";

export default function ProfilePage() {
  useDocumentTitle("Profile");
  const { user, role, logout } = useAuth();

  if (!user) return null;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Account</p>
          <h1 className="page-title">Profile</h1>
          <p className="page-subtitle">Your account details as verified by the backend.</p>
        </div>
      </header>

      <section className="card profile-card" aria-labelledby="profile-details-title">
        <div className="profile-card__avatar" aria-hidden="true">
          {user.name.trim().slice(0, 1).toUpperCase() || "K"}
        </div>
        <div>
          <h2 id="profile-details-title" className="card-title">
            {user.name}
          </h2>
          <dl className="info-list info-list--compact">
            <div>
              <dt>Name</dt>
              <dd>{user.name}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{user.email}</dd>
            </div>
            <div>
              <dt>Role</dt>
              <dd>
                <span className="badge badge--neutral">{role === ROLES.ADMIN ? "Admin" : "Fan"}</span>
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="card" aria-labelledby="session-title">
        <h2 id="session-title" className="card-title">
          Session
        </h2>
        <p className="card-text">
          Your session is kept in this browser tab only. Logging out clears your session here and stops live updates.
          The backend still checks your token on every protected request.
        </p>
        <button type="button" className="btn btn--secondary" onClick={logout}>
          Log out
        </button>
      </section>
    </div>
  );
}
