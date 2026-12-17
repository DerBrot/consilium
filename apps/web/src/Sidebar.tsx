import type { ReactNode } from "react";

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
    </aside>
  );
}
