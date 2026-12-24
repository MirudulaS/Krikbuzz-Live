import { Link } from "react-router-dom";
import { ROUTES } from "../shared/constants/routes.js";
import BrandLogo from "../shared/components/BrandLogo.jsx";
import { useDocumentTitle } from "../shared/hooks/useDocumentTitle.js";

export default function NotFoundPage() {
  useDocumentTitle("Page not found");
  return (
    <main className="not-found">
      <BrandLogo />
      <section className="state-card" role="alert">
        <p className="eyebrow">404</p>
        <h1 className="state-card__title">Page not found</h1>
        <p className="state-card__text">The page you opened does not exist or has moved.</p>
        <Link className="btn btn--primary" to={ROUTES.MATCHES}>
          Go to Matches
        </Link>
      </section>
    </main>
  );
}
