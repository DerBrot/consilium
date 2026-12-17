import { useEffect, useState, type FormEvent } from "react";
import { MIN_PASSWORD_LENGTH } from "@consilium/shared";
import { api } from "../api.js";
import { useAuth } from "./auth.js";

interface ServerStatus {
  signupOpen: boolean;
  firstUser: boolean;
}

/** Sign-in and sign-up for the planning area. */
export function AuthScreen() {
  const { login, register } = useAuth();
  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [mode, setMode] = useState<"login" | "register">("login");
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
      .catch(() => setStatus({ signupOpen: false, firstUser: false }));
  }, []);

  const registering = mode === "register";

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
      <div className="auth-badge" aria-hidden="true">
        C
      </div>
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
          : "Sign in to see your projects. Your whiteboard works without an account."}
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
