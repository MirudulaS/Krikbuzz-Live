import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import PasswordField from "../components/PasswordField.jsx";
import { validateSignup, PASSWORD_MIN_LENGTH, PASSWORD_MAX_BYTES, NAME_MAX_LENGTH } from "../utils/validation.js";
import { Spinner } from "../../../shared/components/StateViews.jsx";
import { ROUTES } from "../../../shared/constants/routes.js";
import { useDocumentTitle } from "../../../shared/hooks/useDocumentTitle.js";

const INITIAL_VALUES = { name: "", email: "", password: "", confirmPassword: "" };

export default function SignupPage() {
  useDocumentTitle("Sign up");
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const update = (field) => (event) => {
    const value = event.target.value;
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) return;
    const nextErrors = validateSignup(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    submittingRef.current = true;
    setSubmitting(true);
    setFormError("");
    try {
      const result = await signup(values);
      if (result.authenticated) {
        navigate(ROUTES.MATCHES, { replace: true });
      } else {
        navigate(ROUTES.LOGIN, { replace: true, state: { notice: "Account created. Log in to continue." } });
      }
    } catch (err) {
      const message = err?.message || "Signup failed. Try again.";
      if (err?.status === 400) {
        const next = {};
        if (/name/i.test(message)) next.name = message;
        if (/email/i.test(message)) next.email = message;
        if (/password/i.test(message)) next.password = message;
        if (Object.keys(next).length > 0) {
          setErrors(next);
          setFormError(message);
        } else {
          setFormError(message);
        }
      } else {
        setFormError(message);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <>
      <header className="auth-card__head">
        <p className="eyebrow">Join Krikbuzz Live</p>
        <h1 className="auth-card__title">Create your account</h1>
        <p className="auth-card__subtitle">One account for live scores, ball-by-ball commentary and match updates.</p>
      </header>

      {formError && (
        <p className="form-error" role="alert">
          {formError}
        </p>
      )}

      <form className="form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label className="field__label" htmlFor="signup-name">
            Full name
          </label>
          <input
            id="signup-name"
            name="name"
            className={`input${errors.name ? " input--invalid" : ""}`}
            type="text"
            autoComplete="name"
            placeholder="Your name"
            maxLength={NAME_MAX_LENGTH + 10}
            value={values.name}
            onChange={update("name")}
            aria-invalid={errors.name ? "true" : undefined}
            aria-describedby={errors.name ? "signup-name-error" : undefined}
          />
          {errors.name && (
            <p id="signup-name-error" className="field__error">
              {errors.name}
            </p>
          )}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="signup-email">
            Email
          </label>
          <input
            id="signup-email"
            name="email"
            className={`input${errors.email ? " input--invalid" : ""}`}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={values.email}
            onChange={update("email")}
            aria-invalid={errors.email ? "true" : undefined}
            aria-describedby={errors.email ? "signup-email-error" : undefined}
          />
          {errors.email && (
            <p id="signup-email-error" className="field__error">
              {errors.email}
            </p>
          )}
        </div>

        <PasswordField
          id="signup-password"
          label="Password"
          value={values.password}
          onChange={update("password")}
          error={errors.password}
          hint={`At least ${PASSWORD_MIN_LENGTH} characters. Up to ${PASSWORD_MAX_BYTES} bytes.`}
          autoComplete="new-password"
          placeholder="Create a password"
        />

        <PasswordField
          id="signup-confirm-password"
          label="Confirm password"
          value={values.confirmPassword}
          onChange={update("confirmPassword")}
          error={errors.confirmPassword}
          hint="Use the same password again."
          autoComplete="new-password"
          placeholder="Repeat your password"
        />

        <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
          {submitting ? (
            <>
              <Spinner label="Creating account" /> Creating account…
            </>
          ) : (
            "Create account"
          )}
        </button>
      </form>

      <p className="auth-switch">
        Already have an account?{" "}
        <Link className="link" to={ROUTES.LOGIN}>
          Log in
        </Link>
      </p>
    </>
  );
}
