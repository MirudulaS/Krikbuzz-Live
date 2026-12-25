import { Navigate, Route, Routes } from "react-router-dom";
import AuthLayout from "../layouts/AuthLayout.jsx";
import MainLayout from "../layouts/MainLayout.jsx";
import LoginPage from "../modules/auth/pages/LoginPage.jsx";
import SignupPage from "../modules/auth/pages/SignupPage.jsx";
import ProfilePage from "../modules/auth/pages/ProfilePage.jsx";
import { AdminPage, AdminSimulatorPage } from "../modules/auth/pages/AdminPages.jsx";
import { PublicOnly, RequireAuth, RequireRole } from "../modules/auth/components/ProtectedRoute.jsx";
import MatchesPage from "../modules/match-centre/pages/MatchesPage.jsx";
import MatchDetailsPage from "../modules/match-centre/pages/MatchDetailsPage.jsx";
import OverallLeaderboardPage from "../modules/leaderboard/pages/OverallLeaderboardPage.jsx";
import NotFoundPage from "./NotFoundPage.jsx";
import { ROLES, ROUTES } from "../shared/constants/routes.js";

export default function AppRoutes() {
  return (
    <Routes>
      <Route
        element={
          <PublicOnly>
            <AuthLayout />
          </PublicOnly>
        }
      >
        <Route path={ROUTES.LOGIN} element={<LoginPage />} />
        <Route path={ROUTES.SIGNUP} element={<SignupPage />} />
      </Route>

      <Route
        element={
          <RequireAuth>
            <MainLayout />
          </RequireAuth>
        }
      >
        <Route path="/" element={<Navigate to={ROUTES.MATCHES} replace />} />
        <Route path={ROUTES.MATCHES} element={<MatchesPage />} />
        <Route path={`${ROUTES.MATCHES}/:matchId`} element={<MatchDetailsPage />} />
        <Route path={ROUTES.LEADERBOARD} element={<OverallLeaderboardPage />} />
        <Route path={ROUTES.PROFILE} element={<ProfilePage />} />
        <Route
          path={ROUTES.ADMIN}
          element={
            <RequireRole role={ROLES.ADMIN}>
              <AdminPage />
            </RequireRole>
          }
        />
        <Route
          path={ROUTES.ADMIN_SIMULATOR}
          element={
            <RequireRole role={ROLES.ADMIN}>
              <AdminSimulatorPage />
            </RequireRole>
          }
        />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
