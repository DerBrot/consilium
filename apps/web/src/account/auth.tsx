import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { User } from "@consilium/shared";
import { api, ApiError } from "../api.js";

type AuthState =
  | { status: "loading" }
  | { status: "offline" }
  | { status: "signedOut" }
  | { status: "signedIn"; user: User };

interface AuthApi {
  state: AuthState;
  user: User | null;
  login(email: string, password: string): Promise<void>;
  register(email: string, displayName: string, password: string): Promise<void>;
  logout(): Promise<void>;
  refresh(): Promise<void>;
  /** Sets a new password from an emailed link and signs in. */
  resetPassword(token: string, password: string): Promise<void>;
  /** Replaces the signed-in user after their account changed. */
  setUser(user: User): void;
}

const AuthContext = createContext<AuthApi | null>(null);

/** Asks the server who is signed in. A missing or failing server counts as offline. */
async function loadSession(): Promise<AuthState> {
  try {
    const { user } = await api<{ user: User | null }>("/api/auth/me");
    return user ? { status: "signedIn", user } : { status: "signedOut" };
  } catch (error) {
    return error instanceof ApiError && error.status !== 0 && error.status < 500
      ? { status: "signedOut" }
      : { status: "offline" };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  const refresh = useCallback(async () => setState(await loadSession()), []);

  useEffect(() => {
    let active = true;
    void loadSession().then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo<AuthApi>(
    () => ({
      state,
      user: state.status === "signedIn" ? state.user : null,
      refresh,
      async login(email, password) {
        const { user } = await api<{ user: User }>("/api/auth/login", {
          method: "POST",
          body: { email, password },
        });
        setState({ status: "signedIn", user });
      },
      async register(email, displayName, password) {
        const { user } = await api<{ user: User }>("/api/auth/register", {
          method: "POST",
          body: { email, displayName, password },
        });
        setState({ status: "signedIn", user });
      },
      async resetPassword(token, password) {
        const { user } = await api<{ user: User }>("/api/auth/reset", {
          method: "POST",
          body: { token, password },
        });
        setState({ status: "signedIn", user });
      },
      setUser(user) {
        setState({ status: "signedIn", user });
      },
      async logout() {
        await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
        setState({ status: "signedOut" });
        // Release the whiteboard database of the account that just signed out.
        void import("../whiteboard/db.js").then((m) => m.closeWhiteboardStores());
      },
    }),
    [state, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthApi {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside <AuthProvider>");
  return auth;
}
