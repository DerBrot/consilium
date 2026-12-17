import { useEffect, useState, type FormEvent } from "react";
import { MIN_PASSWORD_LENGTH, type ServerStatus, type User } from "@consilium/shared";
import { api } from "../api.js";
import { useAuth } from "./auth.js";

/** The signed-in user's own settings. */
export function AccountPage({ user }: { user: User }) {
  const { setUser } = useAuth();
  const [mailEnabled, setMailEnabled] = useState<boolean | null>(null);
  const [name, setName] = useState(user.displayName);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    api<ServerStatus>("/api/auth/status")
      .then((s) => setMailEnabled(s.mailEnabled))
      .catch(() => setMailEnabled(false));
  }, []);

  const update = async (change: { displayName?: string; emailNotifications?: boolean }) => {
    setMessage(null);
    try {
      const { user: updated } = await api<{ user: User }>("/api/auth/me", {
        method: "PATCH",
        body: change,
      });
      setUser(updated);
      setMessage({ kind: "ok", text: "Saved." });
    } catch (e) {
      setMessage({ kind: "error", text: e instanceof Error ? e.message : "Something went wrong." });
    }
  };

  const saveName = (event: FormEvent) => {
    event.preventDefault();
    const next = name.trim();
    if (next && next !== user.displayName) void update({ displayName: next });
  };

  return (
    <>
      <header className="page-header">
        <h1>Account</h1>
        <p>{user.email}</p>
      </header>

      <div className="settings">
        <form className="panel-card settings-card" onSubmit={saveName}>
          <h2>Profile</h2>
          <label className="field">
            <span>Name</span>
            <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="button-row button-row--end">
            <button
              className="button-primary"
              type="submit"
              disabled={!name.trim() || name.trim() === user.displayName}
            >
              Save name
            </button>
          </div>
        </form>

        <section className="panel-card settings-card" aria-labelledby="email-settings">
          <h2 id="email-settings">Notifications</h2>
          <label className="switch-row">
            <span>
              <strong>Email me</strong> when someone assigns me a task or adds me to a project
              {mailEnabled === false && (
                <small className="muted">This server isn't set up to send email yet.</small>
              )}
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={user.emailNotifications}
              disabled={!mailEnabled}
              onChange={(e) => void update({ emailNotifications: e.target.checked })}
            />
          </label>
          <p className="muted small">You always see notifications here in the app.</p>
        </section>

        {message && (
          <p className={message.kind === "ok" ? "form-ok" : "form-error"} role="status">
            {message.text}
          </p>
        )}

        <ChangePassword />
      </div>
    </>
  );
}

function ChangePassword() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [result, setResult] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setResult(null);
    if (next.length < MIN_PASSWORD_LENGTH) {
      return setResult({
        kind: "error",
        text: `Use at least ${MIN_PASSWORD_LENGTH} characters for the new password.`,
      });
    }
    setBusy(true);
    try {
      await api("/api/auth/password", {
        method: "POST",
        body: { currentPassword: current, newPassword: next },
      });
      setCurrent("");
      setNext("");
      setResult({ kind: "ok", text: "Password changed. Other devices were signed out." });
    } catch (e) {
      setResult({ kind: "error", text: e instanceof Error ? e.message : "Something went wrong." });
    }
    setBusy(false);
  };

  return (
    <form className="panel-card settings-card" onSubmit={submit} noValidate>
      <h2>Password</h2>
      <label className="field">
        <span>Current password</span>
        <input
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
      </label>
      <label className="field">
        <span>New password (at least {MIN_PASSWORD_LENGTH} characters)</span>
        <input
          type="password"
          autoComplete="new-password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
      </label>
      {result && (
        <p className={result.kind === "ok" ? "form-ok" : "form-error"} role="status">
          {result.text}
        </p>
      )}
      <div className="button-row button-row--end">
        <button className="button-primary" type="submit" disabled={busy || !current || !next}>
          Change password
        </button>
      </div>
    </form>
  );
}
