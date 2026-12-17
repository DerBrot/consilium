import { canCreateProjects } from "@consilium/shared";
import { AuthScreen } from "./account/AuthScreen.js";
import { useAuth } from "./account/auth.js";

export function Planning({ onOpenWhiteboard }: { onOpenWhiteboard(): void }) {
  const { state } = useAuth();

  const header = (
    <header className="page-header">
      <h1 id="planning-title">Planning</h1>
      <p>Plan projects together with your team.</p>
    </header>
  );

  if (state.status === "loading") {
    return (
      <>
        {header}
        <p className="muted">Connecting…</p>
      </>
    );
  }

  if (state.status === "offline") {
    return (
      <>
        {header}
        <section className="empty-state" aria-labelledby="offline-title">
          <h2 id="offline-title">The planning server can't be reached</h2>
          <p>
            Planning needs the Consilium server. Your whiteboard keeps working offline, right here
            in your browser.
          </p>
          <button className="button-primary" onClick={onOpenWhiteboard}>
            Open whiteboard
          </button>
        </section>
      </>
    );
  }

  if (state.status === "signedOut") {
    return (
      <>
        {header}
        <AuthScreen />
      </>
    );
  }

  const mayCreate = canCreateProjects(state.user.systemRole);
  return (
    <>
      {header}
      <section className="empty-state" aria-labelledby="planning-empty">
        <div className="empty-illustration" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <h2 id="planning-empty">No projects yet</h2>
        {mayCreate ? (
          <p>
            You can create projects. Creating projects, folders and tasks arrives in the next
            update. In the meantime, collect your ideas on the whiteboard.
          </p>
        ) : (
          <p>
            Projects you're added to will show up here. To start your own projects, ask an admin to
            give you the Project creator role.
          </p>
        )}
        <div className="button-row">
          {mayCreate && (
            <button className="button-primary" disabled title="Coming in the next update">
              New project
            </button>
          )}
          <button
            className={mayCreate ? "button-ghost" : "button-primary"}
            onClick={onOpenWhiteboard}
          >
            Open whiteboard
          </button>
        </div>
      </section>
    </>
  );
}
