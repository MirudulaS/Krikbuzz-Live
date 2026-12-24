import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import PasswordField from "../components/PasswordField.jsx";
import { validateLogin } from "../utils/validation.js";
import { Spinner } from "../../../shared/components/StateViews.jsx";
import { ROLES, ROUTES } from "../../../shared/constants/routes.js";
import { useDocumentTitle } from "../../../shared/hooks/useDocumentTitle.js";

export default function LoginPage() {
  useDocumentTitle("Log in");
  const { login, authError, clearAuthError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [values, setValues] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const notice = location.state?.notice ?? "";
  const from = location.state?.from?.pathname ?? "";

  useEffect(() => {
    if (authError) setFormError("");
  }, [authError]);

  const update = (field) => (event) => {
    const value = event.target.value;
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) return;
    const nextErrors = validateLogin(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    submittingRef.current = true;
    setSubmitting(true);
    setFormError("");
    clearAuthError();
    try {
      const user = await login(values);
      const target = from || (user.role === ROLES.ADMIN ? ROUTES.ADMIN : ROUTES.MATCHES);
      navigate(target, { replace: true });
    } catch (err) {
      const message = err?.message || "Login failed. Try again.";
      if (err?.status === 400) {
        const next = {};
        if (/email/i.test(message)) next.email = message;
        if (/password/i.test(message)) next.password = message;
        if (Object.keys(next).length > 0) setErrors(next);
        else setFormError(message);
      } else {
        setFormError(message);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const shownError = formError || authError;

  return (
    <>
      <header className="auth-card__head">
        <p className="eyebrow">Welcome back</p>
        <h1 className="auth-card__title">Log in to Krikbuzz Live</h1>
        <p className="auth-card__subtitle">Follow live matches, every delivery and the full scoreboard.</p>
      </header>

      {notice && !shownError && (
        <p className="form-note" role="status">
          {notice}
        </p>
      )}
      {shownError && (
        <p className="form-error" role="alert">
          {shownError}
        </p>
      )}

      <form className="form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label className="field__label" htmlFor="login-email">
            Email
          </label>
          <input
            id="login-email"
            name="email"
            className={`input${errors.email ? " input--invalid" : ""}`}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={values.email}
            onChange={update("email")}
            aria-invalid={errors.email ? "true" : undefined}
            aria-describedby={errors.email ? "login-email-error" : undefined}
          />
          {errors.email && (
            <p id="login-email-error" className="field__error">
              {errors.email}
            </p>
          )}
        </div>

        <PasswordField
          id="login-password"
          label="Password"
          value={values.password}
          onChange={update("password")}
          error={errors.password}
          autoComplete="current-password"
          placeholder="Enter your password"
        />

        <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
          {submitting ? (
            <>
              <Spinner label="Logging in" /> Logging in…
            </>
          ) : (
            "Log in"
          )}
        </button>
      </form>

      <p className="auth-switch">
        New to Krikbuzz Live?{" "}
        <Link className="link" to={ROUTES.SIGNUP}>
          Create an account
        </Link>
      </p>
    </>
  );
}
