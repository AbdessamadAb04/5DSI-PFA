import { FormEvent, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useSession } from "@/shared/session/SessionContext";
import nextlyticsLogo from "../../../../assets/Nextlytics_logo.png";

type AuthPageProps = {
  mode: "login" | "register";
};

const POST_AUTH_REDIRECT = "/dashboard";

export function AuthPage({ mode }: AuthPageProps) {
  const isRegister = mode === "register";
  const { status, signIn, register } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const routeMessage =
    location.state && typeof location.state.message === "string"
      ? location.state.message
      : null;

  if (status === "ready") {
    return <Navigate to={POST_AUTH_REDIRECT} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (isRegister) {
        await register(name.trim(), email.trim(), password);
      } else {
        await signIn(email.trim(), password, rememberMe);
      }
      navigate(POST_AUTH_REDIRECT, { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authentication failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-layout">
      <section className="auth-panel">
        <div className="page-card auth-page">
      <p className="eyebrow">{isRegister ? "Create your account" : "Welcome back"}</p>
      <h2>{isRegister ? "Get started with Nextlytics" : "Sign in to Nextlytics"}</h2>
      <p className="auth-description">
        {isRegister
          ? "Create an account to securely access your workspace and data workflow."
          : "Sign in to continue to your secure data workspace."}
      </p>
      {routeMessage ? <p className="auth-error" role="status">{routeMessage}</p> : null}
      <form className="auth-form" onSubmit={(event) => void handleSubmit(event)}>
        {isRegister ? (
          <label>
            Name
            <input
              autoComplete="name"
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </label>
        ) : null}
        <label>
          Email
          <input
            autoComplete="email"
            name="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <label className="auth-password-label">
          Password
          <span className="auth-password-field">
            <input
              autoComplete={isRegister ? "new-password" : "current-password"}
              name="password"
              type={showPassword ? "text" : "password"}
              minLength={isRegister ? 8 : undefined}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button
              className="auth-password-toggle"
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((visible) => !visible)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {showPassword ? (
                  <>
                    <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                    <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5.5 0 9 7 9 7a15.7 15.7 0 0 1-3.1 3.8M6.2 6.2C3.9 7.8 3 12 3 12s3.5 7 9 7c1 0 1.9-.2 2.7-.5" />
                  </>
                ) : (
                  <>
                    <path d="M3 12s3.5-7 9-7 9 7 9 7-3.5 7-9 7-9-7-9-7z" />
                    <circle cx="12" cy="12" r="2.5" />
                  </>
                )}
              </svg>
            </button>
          </span>
        </label>
        {!isRegister ? (
          <label className="auth-remember-me">
            <input
              type="checkbox"
              name="remember-me"
              checked={rememberMe}
              onChange={(event) => setRememberMe(event.target.checked)}
            />
            <span>Remember me</span>
          </label>
        ) : null}
        {error ? <p className="auth-error" role="alert">{error}</p> : null}
        <button className="button button-primary auth-submit" type="submit" disabled={submitting}>
          {submitting ? "Please wait…" : isRegister ? "Create account" : "Sign in"}
        </button>
      </form>
      <p className="auth-switch">
        {isRegister ? "Already have an account?" : "New to Nextlytics?"}{" "}
        <Link to={isRegister ? "/login" : "/register"} state={location.state}>
          {isRegister ? "Sign in" : "Create an account"}
        </Link>
      </p>
        </div>
      </section>
      <aside className="auth-visual" aria-label="About Nextlytics">
        <div className="auth-visual-glow auth-visual-glow--primary" aria-hidden="true" />
        <div className="auth-visual-glow auth-visual-glow--secondary" aria-hidden="true" />
        <div className="auth-visual-grid" aria-hidden="true" />
        <div className="auth-visual-content">
          <img
            className="auth-visual-logo"
            src={nextlyticsLogo}
            alt="Nextlytics"
          />
          <h2 className="auth-visual-title">Beyond Customer Data.</h2>
          <p className="auth-visual-tagline">
            Turn raw customer data into clear decisions with segmentation,
            churn prediction, and explainable AI recommendations.
          </p>
          <ul className="auth-visual-features">
            <li>
              <span className="auth-visual-feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.5" /></svg>
              </span>
              Customer segmentation
            </li>
            <li>
              <span className="auth-visual-feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M3 12h4l2-6 4 12 2-6h6" /></svg>
              </span>
              Churn prediction
            </li>
            <li>
              <span className="auth-visual-feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M12 3l2.4 5.3 5.6.7-4.2 3.9 1.2 5.6L12 16.4 7 18.5l1.2-5.6L4 9l5.6-.7z" /></svg>
              </span>
              AI recommendations
            </li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
