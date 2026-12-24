
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { ROLES, ROUTES } from "../../../shared/constants/routes.js";
import AccessDeniedPage from "../pages/AccessDeniedPage.jsx";

function AuthLoading() {
  return (
    <div className="page" role="status" aria-live="polite">
      <p className="page-subtitle">Restoring your session...</p>
    </div>
  );
}

export function RequireAuth({ children }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <AuthLoading />;
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to={ROUTES.LOGIN}
        replace
        state={{ from: location }}
      />
    );
  }

  return children;
}

export function RequireRole({ role, children }) {
  const { isAuthenticated, isLoading, role: currentRole } = useAuth();

  if (isLoading) {
    return <AuthLoading />;
  }

  if (!isAuthenticated) {
    return <Navigate to={ROUTES.LOGIN} replace />;
  }

  if (currentRole !== role) {
    return <AccessDeniedPage />;
  }

  return children;
}

// Public pages (login, signup) send authenticated users to their home page.
export function PublicOnly({ children }) {
  const { isAuthenticated, isLoading, role } = useAuth();

  if (isLoading) {
    return <AuthLoading />;
  }

  if (isAuthenticated) {
    return (
      <Navigate
        to={role === ROLES.ADMIN ? ROUTES.ADMIN : ROUTES.MATCHES}
        replace
      />
    );
  }

  return children;
}
