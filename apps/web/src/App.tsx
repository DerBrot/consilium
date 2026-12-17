import { lazy, Suspense, useState } from "react";
import { Sidebar, type AppArea } from "./Sidebar.js";
import { Planning } from "./planning/Planning.js";
import { UsersPage } from "./account/UsersPage.js";
import { AuthGate } from "./account/AuthGate.js";
import { AuthProvider } from "./account/auth.js";
import type { User } from "@consilium/shared";

const Whiteboard = lazy(() => import("./whiteboard/Whiteboard.js"));

const SIDEBAR_KEY = "consilium:sidebar-collapsed";

export function App() {
  return (
    <AuthProvider>
      <AuthGate>{(user) => <Shell key={user.id} user={user} />}</AuthGate>
    </AuthProvider>
  );
}

/** Everything behind sign-in. Keyed by account, so nothing carries over between accounts. */
function Shell({ user }: { user: User }) {
  const [requested, setArea] = useState<AppArea>("planning");
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === "1");
  // The users page is for admins only; anyone else lands on planning.
  const area = requested === "users" && user.systemRole !== "admin" ? "planning" : requested;

  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem(SIDEBAR_KEY, c ? "0" : "1");
      return !c;
    });
  };

  return (
    <div className="shell">
      <Sidebar area={area} onNavigate={setArea} collapsed={collapsed} onToggle={toggle} />
      {area === "whiteboard" ? (
        <main className="content content--canvas" aria-label="Whiteboard">
          <Suspense fallback={<p className="wb-message">Loading your board…</p>}>
            <Whiteboard userId={user.id} />
          </Suspense>
        </main>
      ) : (
        <main className="content">
          {area === "users" ? (
            <UsersPage />
          ) : (
            <Planning user={user} onOpenWhiteboard={() => setArea("whiteboard")} />
          )}
        </main>
      )}
    </div>
  );
}
