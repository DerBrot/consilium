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
          <section aria-labelledby="planning-title">
            <h1 id="planning-title">Planning</h1>
            <p>Projects, folders and tasks will appear here.</p>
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
