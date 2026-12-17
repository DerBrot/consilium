import { useEffect, useState, type FormEvent } from "react";
import { MIN_PASSWORD_LENGTH, type ServerStatus } from "@consilium/shared";
import { api } from "../api.js";
import { useAuth } from "./auth.js";

/** Sign-in and sign-up for the planning area. */
export function AuthScreen() {
  const { login, register } = useAuth();
  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [mode, setMode] = useState<"login" | "register" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<ServerStatus>("/api/auth/status")
      .then((s) => {
        setStatus(s);
        if (s.firstUser) setMode("register");
      })
      .catch(() => setStatus({ signupOpen: false, firstUser: false, mailEnabled: false }));
  }, []);

  const registering = mode === "register";

  if (mode === "forgot") {
    return <ForgotPassword initialEmail={email} onBack={() => setMode("login")} />;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (registering && password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`);
      return;
    }
    setBusy(true);
    try {
      if (registering) await register(email, displayName, password);
      else await login(email, password);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  };

  const switchMode = () => {
    setMode(registering ? "login" : "register");
    setError(null);
  };

  return (
    <section className="auth-card" aria-labelledby="auth-title">
      <h2 id="auth-title">
        {registering
          ? status?.firstUser
            ? "Set up Consilium"
            : "Create your account"
          : "Welcome back"}
      </h2>
      <p className="auth-lead">
        {registering
          ? status?.firstUser
            ? "You're the first person here, so your account will manage this server."
            : "Create an account to plan projects with your team."
          : "Sign in to your projects and your private whiteboard."}
      </p>

      <form className="auth-form" onSubmit={submit} noValidate>
        <label>
          <span>Email</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {registering && (
          <label>
            <span>Name</span>
            <input
              autoComplete="name"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </label>
        )}
        <label>
          <span>Password</span>
          <input
            type="password"
            autoComplete={registering ? "new-password" : "current-password"}
            required
            minLength={registering ? MIN_PASSWORD_LENGTH : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {registering && <small>At least {MIN_PASSWORD_LENGTH} characters.</small>}
        </label>
        {!registering && status?.mailEnabled && (
          <button
            type="button"
            className="link-button forgot-link"
            onClick={() => setMode("forgot")}
          >
            Forgot your password?
          </button>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button-primary" type="submit" disabled={busy}>
          {busy ? "Please wait…" : registering ? "Create account" : "Sign in"}
        </button>
      </form>

      {status && !status.firstUser && (registering || status.signupOpen) && (
        <p className="auth-switch">
          {registering ? "Already have an account?" : "New here?"}{" "}
          <button type="button" className="link-button" onClick={switchMode}>
            {registering ? "Sign in" : "Create an account"}
          </button>
        </p>
      )}
    </section>
  );
}

function ForgotPassword({ initialEmail, onBack }: { initialEmail: string; onBack(): void }) {
  const [email, setEmail] = useState(initialEmail);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api("/api/auth/forgot", { method: "POST", body: { email } });
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
    setBusy(false);
  };

  return (
    <section className="auth-card" aria-labelledby="forgot-title">
      <h2 id="forgot-title">Reset your password</h2>
      {sent ? (
        <p className="auth-lead" role="status">
          If an account with this email exists, we've sent a link to choose a new password. It works
          for one hour.
        </p>
      ) : (
        <>
          <p className="auth-lead">We'll email you a link to choose a new password.</p>
          <form className="auth-form" onSubmit={submit}>
            <label>
              <span>Email</span>
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="button-primary" type="submit" disabled={busy}>
              Send link
            </button>
          </form>
        </>
      )}
      <p className="auth-switch">
        <button type="button" className="link-button" onClick={onBack}>
          Back to sign in
        </button>
      </p>
    </section>
  );
}

/** Shown when the page was opened from a password reset email. */
export function ResetPassword({ token, onDone }: { token: string; onDone(): void }) {
  const { resetPassword } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password.length < MIN_PASSWORD_LENGTH) {
      return setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`);
    }
    if (password !== confirm) return setError("The two passwords don't match.");
    setBusy(true);
    try {
      await resetPassword(token, password);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  };

  return (
    <section className="auth-card" aria-labelledby="reset-title">
      <h2 id="reset-title">Choose a new password</h2>
      <p className="auth-lead">You'll be signed out on all other devices.</p>
      <form className="auth-form" onSubmit={submit} noValidate>
        <label>
          <span>New password</span>
          <input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <small>At least {MIN_PASSWORD_LENGTH} characters.</small>
        </label>
        <label>
          <span>Repeat new password</span>
          <input
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button-primary" type="submit" disabled={busy}>
          Save password and sign in
        </button>
      </form>
      <p className="auth-switch">
        <button type="button" className="link-button" onClick={onDone}>
          Cancel
        </button>
      </p>
    </section>
  );
}
