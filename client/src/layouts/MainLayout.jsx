import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../modules/auth/context/AuthContext.jsx";
import BrandLogo from "../shared/components/BrandLogo.jsx";
import Icon from "../shared/components/Icon.jsx";
import LiveIndicator from "../modules/live-engine/components/LiveIndicator.jsx";
import ConnectionStatus from "../modules/live-engine/components/ConnectionStatus.jsx";
import NotificationBell from "../modules/notifications/components/NotificationBell.jsx";
import NotificationToast from "../modules/notifications/components/NotificationToast.jsx";
import CelebrationOverlay from "../modules/notifications/components/CelebrationOverlay.jsx";
import { ROLES, ROUTES } from "../shared/constants/routes.js";

const FAN_NAV = [
  { to: ROUTES.MATCHES, label: "Matches", icon: "matches", end: true },
  { to: `${ROUTES.MATCHES}?status=live`, label: "Live Centre", icon: "live", end: true, isLive: true },
  { to: ROUTES.LEADERBOARD, label: "Leaderboard", icon: "leaderboard", end: true },
  { to: ROUTES.PROFILE, label: "Profile", icon: "profile" },
];

const ADMIN_NAV = [
  { to: ROUTES.ADMIN, label: "Dashboard", icon: "dashboard", end: true },
  { to: ROUTES.MATCHES, label: "Matches", icon: "matches" },
  { to: ROUTES.LEADERBOARD, label: "Leaderboard", icon: "leaderboard" },
  { to: ROUTES.ADMIN_SIMULATOR, label: "Simulator controls", icon: "simulator" },
  { to: ROUTES.PROFILE, label: "Profile", icon: "profile" },
];

export default function MainLayout() {
  const { user, role, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isAdmin = role === ROLES.ADMIN;
  const items = isAdmin ? ADMIN_NAV : FAN_NAV;
  const onMatchPage = /^\/matches\/[^/]+/.test(location.pathname);

  const handleLogout = () => {
    logout();
    navigate(ROUTES.LOGIN, { replace: true });
  };

  const isLiveRoute = (to) => to.includes("status=live");

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <header className="topbar">
        <Link to={isAdmin ? ROUTES.ADMIN : ROUTES.MATCHES} className="topbar__brand" aria-label="Krikbuzz Live home">
          <BrandLogo />
        </Link>

        <div className="topbar__status" aria-label="Match status">
          {onMatchPage ? (
            <div className="topbar__live">
              <LiveIndicator />
              <ConnectionStatus compact />
            </div>
          ) : (
            <span className="topbar__tagline">Real-time cricket</span>
          )}
        </div>

        <div className="topbar__user">
          <NotificationBell />
          <span className="topbar__user-text">
            <span className="topbar__user-name">{user?.name}</span>
            <span className="topbar__user-role">{isAdmin ? "Admin" : "Fan"}</span>
          </span>
          <button type="button" className="icon-button" onClick={handleLogout} aria-label="Log out" title="Log out">
            <Icon name="logout" />
          </button>
        </div>
      </header>

      <div className="app-body">
        <aside className="sidebar" aria-label="Main navigation">
          <nav className="sidebar__nav">
            <p className="sidebar__label">Menu</p>
            {items.map((item) => (
              <NavLink
                key={item.label}
                to={item.to}
                end={item.end}
                className={({ isActive }) => {
                  const active = item.isLive
                    ? isActive && new URLSearchParams(location.search).get("status") === "live"
                    : isActive;
                  return `nav-link${active ? " is-active" : ""}`;
                }}
              >
                <Icon name={item.icon} />
                <span>{item.label}</span>
              </NavLink>
            ))}
            <button type="button" className="nav-link nav-link--button" onClick={handleLogout}>
              <Icon name="logout" />
              <span>Log out</span>
            </button>
          </nav>
          <div className="sidebar__foot">
            <p className="sidebar__note">Live updates use one managed connection per match.</p>
          </div>
        </aside>

        <main className="main-content" id="main-content" tabIndex={-1}>
          <Outlet />
        </main>
        <NotificationToast />
        <CelebrationOverlay />
      </div>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {(isAdmin
          ? [
              { to: ROUTES.ADMIN, label: "Dashboard", icon: "dashboard", end: true },
              { to: ROUTES.MATCHES, label: "Matches", icon: "matches" },
              { to: ROUTES.LEADERBOARD, label: "Leaderboard", icon: "leaderboard" },
              { to: ROUTES.PROFILE, label: "Profile", icon: "profile" },
            ]
          : [
              { to: ROUTES.MATCHES, label: "Matches", icon: "matches", end: true },
              { to: `${ROUTES.MATCHES}?status=live`, label: "Live", icon: "live", isLive: true },
              { to: ROUTES.LEADERBOARD, label: "Leaderboard", icon: "leaderboard" },
              { to: ROUTES.PROFILE, label: "Profile", icon: "profile" },
            ]
        ).map((item) => (
          <NavLink
            key={item.label}
            to={item.to}
            end={item.end}
            className={({ isActive }) => {
              const active = item.isLive
                ? isActive && new URLSearchParams(location.search).get("status") === "live"
                : isActive;
              return `bottom-nav__link${active ? " is-active" : ""}`;
            }}
          >
            <Icon name={item.icon} size={20} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
