import type { ReactNode } from "react";
import type { User } from "@consilium/shared";
import { AuthScreen } from "./AuthScreen.js";
import { useAuth } from "./auth.js";

/**
 * Shows the app only to signed-in people. Everyone else sees the sign-in page and nothing of
 * the planning area or the whiteboard.
 */
export function AuthGate({ children }: { children(user: User): ReactNode }) {
  const { state, refresh } = useAuth();

  if (state.status === "signedIn") return children(state.user);

  return (
    <main className="auth-page">
      <div className="auth-brand">
        <span className="sidebar-logo" aria-hidden="true">
          C
        </span>
        <span className="sidebar-name">Consilium</span>
      </div>
      {state.status === "loading" && <p className="muted">Connecting…</p>}
      {state.status === "signedOut" && <AuthScreen />}
      {state.status === "offline" && (
        <section className="auth-card" aria-labelledby="offline-title">
          <h2 id="offline-title">The server can't be reached</h2>
          <p className="auth-lead">
            Consilium needs its server to sign you in. Check that it is running, then try again.
          </p>
          <button className="button-primary" onClick={() => void refresh()}>
            Try again
          </button>
        </section>
      )}
    </main>
  );
}
