import type { ReactNode } from "react";
import { useTheme, type ThemePreference } from "./theme.js";

export type AppArea = "planning" | "whiteboard";

interface Props {
  area: AppArea;
  onNavigate(area: AppArea): void;
  collapsed: boolean;
  onToggle(): void;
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
  { id: "whiteboard", label: "Whiteboard", icon: <WhiteboardIcon /> },
];

export function Sidebar({ area, onNavigate, collapsed, onToggle }: Props) {
  return (
    <aside className={`sidebar${collapsed ? " is-collapsed" : ""}`} aria-label="Main">
      <div className="sidebar-brand">
        <span className="sidebar-logo" aria-hidden="true">
          C
        </span>
        {!collapsed && <span className="sidebar-name">Consilium</span>}
      </div>
      <nav className="sidebar-nav">
        {ITEMS.map((item) => (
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
