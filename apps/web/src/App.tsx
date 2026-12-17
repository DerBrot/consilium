import { useState } from "react";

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
      <main className="content">
        {area === "planning" ? (
          <section aria-labelledby="planning-title">
            <h1 id="planning-title">Planning</h1>
            <p>Projects, folders and tasks will appear here.</p>
          </section>
        ) : (
          <section aria-labelledby="whiteboard-title">
            <h1 id="whiteboard-title">Whiteboard</h1>
            <p>Your private board. Everything here stays in this browser.</p>
          </section>
        )}
      </main>
    </div>
  );
}
