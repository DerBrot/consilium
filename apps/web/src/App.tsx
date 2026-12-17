import { lazy, Suspense, useState } from "react";

const Whiteboard = lazy(() => import("./whiteboard/Whiteboard.js"));

type Area = "planning" | "whiteboard";

export function App() {
  const [area, setArea] = useState<Area>("planning");

  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">Consilium</span>
        <nav aria-label="Main">
          <button aria-pressed={area === "planning"} onClick={() => setArea("planning")}>
            Planning
          </button>
          <button aria-pressed={area === "whiteboard"} onClick={() => setArea("whiteboard")}>
            Whiteboard
          </button>
        </nav>
      </header>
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
