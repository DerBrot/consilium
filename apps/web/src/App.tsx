import { lazy, Suspense, useState } from "react";
import { Sidebar, type AppArea } from "./Sidebar.js";
import { Planning } from "./Planning.js";
import { UsersPage } from "./account/UsersPage.js";
import { AuthProvider, useAuth } from "./account/auth.js";

const Whiteboard = lazy(() => import("./whiteboard/Whiteboard.js"));

const SIDEBAR_KEY = "consilium:sidebar-collapsed";

export function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}

function Shell() {
  const { user } = useAuth();
  const [requested, setArea] = useState<AppArea>("planning");
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === "1");
  // The users page is for admins only; anyone else lands on planning.
  const area = requested === "users" && user?.systemRole !== "admin" ? "planning" : requested;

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
            <Whiteboard />
          </Suspense>
        </main>
      ) : (
        <main className="content">
          {area === "users" ? (
            <UsersPage />
          ) : (
            <Planning onOpenWhiteboard={() => setArea("whiteboard")} />
          )}
        </main>
      )}
    </div>
  );
}
