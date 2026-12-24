import { Link } from "react-router-dom";
import { ROUTES } from "../../../shared/constants/routes.js";
import { useDocumentTitle } from "../../../shared/hooks/useDocumentTitle.js";

export default function AccessDeniedPage() {
  useDocumentTitle("Access denied");
  return (
    <section className="state-card state-card--error" role="alert">
      <p className="eyebrow">403 · Access denied</p>
      <h1 className="state-card__title">You do not have access to this page</h1>
      <p className="state-card__text">
        This area is for administrators. Your account can follow matches and live commentary.
      </p>
      <Link className="btn btn--primary" to={ROUTES.MATCHES}>
        Go to Matches
      </Link>
    </section>
  );
}
