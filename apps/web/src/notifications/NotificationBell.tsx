import { useEffect, useRef, useState } from "react";
import type { NotificationView } from "@consilium/shared";
import { useNotifications } from "./NotificationsProvider.js";
import { describe, timeAgo } from "./text.js";

const BellIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M6 9.5a6 6 0 0 1 12 0c0 4.5 2 6 2 6H4s2-1.5 2-6" />
    <path d="M10 19a2.2 2.2 0 0 0 4 0" />
  </svg>
);

interface Props {
  collapsed: boolean;
  onOpen(n: NotificationView): void;
}

/** Sidebar button with the unread count and a list of recent notifications. */
export function NotificationBell({ collapsed, onOpen }: Props) {
  const { items, unread, markRead, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const label = unread > 0 ? `Notifications, ${unread} unread` : "Notifications";

  return (
    <div className="bell" ref={ref}>
      <button
        className="sidebar-item"
        aria-label={label}
        aria-expanded={open}
        title={collapsed ? label : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="bell-icon">
          <BellIcon />
          {unread > 0 && (
            <span className="bell-badge" aria-hidden="true">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </span>
        {!collapsed && <span>Notifications</span>}
      </button>
      {open && (
        <section className="notification-panel" aria-label="Notifications">
          <header>
            <h2>Notifications</h2>
            {unread > 0 && (
              <button className="link-button" onClick={markAllRead}>
                Mark all as read
              </button>
            )}
          </header>
          {items.length === 0 ? (
            <p className="muted notification-empty">
              Nothing yet. You'll hear here when someone assigns you a task or adds you to a
              project.
            </p>
          ) : (
            <ul role="list">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    className={`notification-item${n.readAt ? "" : " is-unread"}`}
                    onClick={() => {
                      markRead(n.id);
                      setOpen(false);
                      onOpen(n);
                    }}
                  >
                    <span className="avatar avatar--tiny" aria-hidden="true">
                      {n.actorName.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="notification-text">
                      <span>{describe(n)}</span>
                      <span className="notification-meta">
                        {n.projectName} · {timeAgo(n.createdAt)}
                      </span>
                    </span>
                    {!n.readAt && <span className="unread-dot" aria-label="Unread" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

/** Short pop-ups for notifications that arrive while the app is open. */
export function NotificationToasts({ onOpen }: { onOpen(n: NotificationView): void }) {
  const { toasts, dismissToast, markRead } = useNotifications();
  if (toasts.length === 0) return null;
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((n) => (
        <div key={n.id} className="toast">
          <button
            className="toast-body"
            onClick={() => {
              markRead(n.id);
              dismissToast(n.id);
              onOpen(n);
            }}
          >
            <span className="avatar avatar--tiny" aria-hidden="true">
              {n.actorName.slice(0, 1).toUpperCase()}
            </span>
            <span className="notification-text">
              <span>{describe(n)}</span>
              <span className="notification-meta">{n.projectName}</span>
            </span>
          </button>
          <button className="icon-button" aria-label="Dismiss" onClick={() => dismissToast(n.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
