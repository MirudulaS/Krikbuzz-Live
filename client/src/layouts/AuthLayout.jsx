import { Outlet } from "react-router-dom";
import BrandLogo from "../shared/components/BrandLogo.jsx";

export default function AuthLayout() {
  return (
    <div className="auth-shell">
      <a className="skip-link" href="#auth-main">
        Skip to form
      </a>
      <aside className="auth-aside">
        <BrandLogo />
        <div className="auth-aside__body">
          <p className="eyebrow eyebrow--light">Live cricket, clearly</p>
          <h2 className="auth-aside__title">Every ball, every run, without a refresh.</h2>
          <p className="auth-aside__text">
            Krikbuzz Live brings the scoreboard and ball-by-ball commentary together in one calm, real-time view.
          </p>
        </div>
        <ul className="auth-aside__points">
          <li>Live scoreboard synced with each delivery</li>
          <li>Ball-by-ball commentary with fours, sixes and wickets</li>
          <li>Automatic recovery when the connection drops</li>
        </ul>
        <p className="auth-aside__foot">Built for cricket fans and match administrators.</p>
      </aside>

      <main className="auth-main" id="auth-main">
        <div className="auth-card">
          <div className="auth-card__brand">
            <BrandLogo />
          </div>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
