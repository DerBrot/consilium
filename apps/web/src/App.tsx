import { lazy, Suspense, useEffect, useState } from "react";
import { Sidebar, type AppArea } from "./Sidebar.js";
import { Planning, type PlanningTarget } from "./planning/Planning.js";
import { CalendarPage } from "./planning/CalendarPage.js";
import { UsersPage } from "./account/UsersPage.js";
import { AccountPage } from "./account/AccountPage.js";
import { AuthGate } from "./account/AuthGate.js";
import { AuthProvider } from "./account/auth.js";
import type { NotificationView, User } from "@consilium/shared";
import { NotificationsProvider } from "./notifications/NotificationsProvider.js";
import { NotificationToasts } from "./notifications/NotificationBell.js";

const Whiteboard = lazy(() => import("./whiteboard/Whiteboard.js"));

const SIDEBAR_KEY = "consilium:sidebar-collapsed";

export function App() {
  return (
    <AuthProvider>
      <AuthGate>
        {(user) => (
          <NotificationsProvider key={user.id}>
            <Shell key={user.id} user={user} />
          </NotificationsProvider>
        )}
      </AuthGate>
    </AuthProvider>
  );
}

/** Everything behind sign-in. Keyed by account, so nothing carries over between accounts. */
function Shell({ user }: { user: User }) {
  const [requested, setArea] = useState<AppArea>("planning");
  // Where planning should open, e.g. a task clicked in the calendar or an email link.
  const [target, setTarget] = useState<PlanningTarget | null>(takeLinkTarget);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === "1");
  // Links from email opened in a tab that already shows Consilium only change the fragment.
  useEffect(() => {
    const onHash = () => {
      const next = takeLinkTarget();
      if (next) {
        setTarget({ ...next, seq: Date.now() });
        setArea("planning");
      }
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // The users page is for admins only; anyone else lands on planning.
  const area = requested === "users" && user.systemRole !== "admin" ? "planning" : requested;

  const openTask = (projectId: string, taskId?: string | null) => {
    setTarget({ projectId, taskId: taskId ?? undefined, seq: Date.now() });
    setArea("planning");
  };
  const openNotification = (n: NotificationView) => openTask(n.projectId, n.taskId);

  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem(SIDEBAR_KEY, c ? "0" : "1");
      return !c;
    });
  };

  return (
    <div className="shell">
      <Sidebar
        area={area}
        onNavigate={(next) => {
          setTarget(null);
          setArea(next);
        }}
        collapsed={collapsed}
        onToggle={toggle}
        onOpenNotification={openNotification}
      />
      <NotificationToasts onOpen={openNotification} />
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
          ) : area === "account" ? (
            <AccountPage user={user} />
          ) : area === "calendar" ? (
            <CalendarPage user={user} onOpenTask={openTask} />
          ) : (
            <Planning
              key={target ? `${target.projectId}/${target.taskId}/${target.seq}` : "list"}
              user={user}
              initial={target}
              onOpenWhiteboard={() => setArea("whiteboard")}
            />
          )}
        </main>
      )}
    </div>
  );
}

/** Reads and clears a link like `#project=…&task=…` from an email. */
function takeLinkTarget(): PlanningTarget | null {
  const params = new URLSearchParams(location.hash.slice(1));
  const projectId = params.get("project");
  if (!projectId) return null;
  history.replaceState(null, "", location.pathname + location.search);
  return { projectId, taskId: params.get("task") ?? undefined, seq: 0 };
}
