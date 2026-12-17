import type { ReactNode } from "react";
import type { SystemRole } from "@consilium/shared";
import { useTheme, type ThemePreference } from "./theme.js";
import { useAuth } from "./account/auth.js";
import { NotificationBell } from "./notifications/NotificationBell.js";
import type { NotificationView } from "@consilium/shared";

export type AppArea = "planning" | "calendar" | "whiteboard" | "users" | "account";

interface Props {
  area: AppArea;
  onNavigate(area: AppArea): void;
  collapsed: boolean;
  onToggle(): void;
  onOpenNotification(n: NotificationView): void;
}

const PlanningIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M9 6h11M9 12h11M9 18h11" />
    <path d="m3.5 6 1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17" />
  </svg>
);

const WhiteboardIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <rect x="3" y="4" width="8" height="6" rx="1.5" />
    <rect x="13" y="14" width="8" height="6" rx="1.5" />
    <path d="M11 7c5 0 2 10 2 10" />
  </svg>
);

const CalendarIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
    <path d="M8 14h2M14 14h2M8 17h2" />
  </svg>
);

const UsersIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" />
    <path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.8c1.5.8 2.6 2.5 3 5.2" />
  </svg>
);

const SignOutIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" />
  </svg>
);

const ROLE_LABEL: Record<SystemRole, string> = {
  admin: "Admin",
  projectCreator: "Project creator",
  member: "Member",
};

function AccountBox({
  collapsed,
  active,
  onOpen,
}: {
  collapsed: boolean;
  active: boolean;
  onOpen(): void;
}) {
  const { user, logout } = useAuth();
  if (!user) return null;
  const initial = user.displayName.slice(0, 1).toUpperCase();
  if (collapsed) {
    return (
      <button
        className="sidebar-item"
        aria-label={`Sign out ${user.displayName}`}
        title={`Signed in as ${user.displayName}. Click to sign out.`}
        onClick={() => void logout()}
      >
        <span className="avatar avatar--small" aria-hidden="true">
          {initial}
        </span>
      </button>
    );
  }
  return (
    <div className="account-box">
      <button
        className="account-open"
        aria-label="Account settings"
        aria-pressed={active}
        title="Account settings"
        onClick={onOpen}
      >
        <span className="avatar" aria-hidden="true">
          {initial}
        </span>
        <span className="account-text">
          <strong>{user.displayName}</strong>
          <span>{ROLE_LABEL[user.systemRole]}</span>
        </span>
      </button>
      <button
        className="icon-button"
        aria-label="Sign out"
        title="Sign out"
        onClick={() => void logout()}
      >
        <SignOutIcon />
      </button>
    </div>
  );
}

const SunIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);

const MoonIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
  </svg>
);

const AutoIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <rect x="3" y="4" width="18" height="13" rx="2.5" />
    <path d="M8 21h8M12 17v4" />
  </svg>
);

const THEMES: { id: ThemePreference; label: string; icon: ReactNode }[] = [
  { id: "light", label: "Light", icon: <SunIcon /> },
  { id: "dark", label: "Dark", icon: <MoonIcon /> },
  { id: "system", label: "System", icon: <AutoIcon /> },
];

function ThemeSwitch({ collapsed }: { collapsed: boolean }) {
  const { preference, theme, setPreference } = useTheme();
  if (collapsed) {
    const next = theme === "dark" ? "light" : "dark";
    return (
      <button
        className="sidebar-item"
        aria-label={`Switch to ${next} mode`}
        title={`Switch to ${next} mode`}
        onClick={() => setPreference(next)}
      >
        {theme === "dark" ? <MoonIcon /> : <SunIcon />}
      </button>
    );
  }
  return (
    <div className="theme-switch" role="radiogroup" aria-label="Colour theme">
      {THEMES.map((t) => (
        <button
          key={t.id}
          role="radio"
          aria-checked={preference === t.id}
          aria-label={`${t.label} theme`}
          title={`${t.label} theme`}
          onClick={() => setPreference(t.id)}
        >
          {t.icon}
        </button>
      ))}
    </div>
  );
}

const ITEMS: { id: AppArea; label: string; icon: ReactNode }[] = [
  { id: "planning", label: "Planning", icon: <PlanningIcon /> },
  { id: "calendar", label: "Calendar", icon: <CalendarIcon /> },
  { id: "whiteboard", label: "Whiteboard", icon: <WhiteboardIcon /> },
];

export function Sidebar({ area, onNavigate, collapsed, onToggle, onOpenNotification }: Props) {
  const { user } = useAuth();
  const items =
    user?.systemRole === "admin"
      ? [...ITEMS, { id: "users" as const, label: "Users", icon: <UsersIcon /> }]
      : ITEMS;
  return (
    <aside className={`sidebar${collapsed ? " is-collapsed" : ""}`} aria-label="Main">
      <div className="sidebar-brand">
        <span className="sidebar-logo" aria-hidden="true">
          C
        </span>
        {!collapsed && <span className="sidebar-name">Consilium</span>}
      </div>
      <nav className="sidebar-nav">
        {items.map((item) => (
          <button
            key={item.id}
            className="sidebar-item"
            aria-pressed={area === item.id}
            aria-label={item.label}
            title={collapsed ? item.label : undefined}
            onClick={() => onNavigate(item.id)}
          >
            {item.icon}
            {!collapsed && <span>{item.label}</span>}
          </button>
        ))}
      </nav>
      <div className="sidebar-footer">
        <NotificationBell collapsed={collapsed} onOpen={onOpenNotification} />
        <AccountBox
          collapsed={collapsed}
          active={area === "account"}
          onOpen={() => onNavigate("account")}
        />
        <ThemeSwitch collapsed={collapsed} />
        <button
          className="sidebar-toggle"
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <span aria-hidden="true">{collapsed ? "»" : "«"}</span>
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </aside>
  );
}
