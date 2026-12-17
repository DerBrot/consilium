import { lazy, Suspense, useState } from "react";
import { Sidebar, type AppArea } from "./Sidebar.js";

const Whiteboard = lazy(() => import("./whiteboard/Whiteboard.js"));

const SIDEBAR_KEY = "consilium:sidebar-collapsed";

export function App() {
  const [area, setArea] = useState<AppArea>("planning");
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === "1");

  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem(SIDEBAR_KEY, c ? "0" : "1");
      return !c;
    });
  };

  return (
    <div className="shell">
      <Sidebar area={area} onNavigate={setArea} collapsed={collapsed} onToggle={toggle} />
      {area === "planning" ? (
        <main className="content">
          <header className="page-header">
            <h1 id="planning-title">Planning</h1>
            <p>Plan projects together with your team.</p>
          </header>
          <section className="empty-state" aria-labelledby="planning-title">
            <div className="empty-illustration" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <h2>No projects yet</h2>
            <p>
              Projects, folders and tasks will live here. In the meantime, collect your ideas on the
              whiteboard.
            </p>
            <button className="button-primary" onClick={() => setArea("whiteboard")}>
              Open whiteboard
            </button>
          </section>
        </main>
      ) : (
        <main className="content content--canvas" aria-label="Whiteboard">
          <Suspense fallback={<p className="wb-message">Loading your board…</p>}>
            <Whiteboard />
          </Suspense>
        </main>
      )}
    </div>
  );
}
