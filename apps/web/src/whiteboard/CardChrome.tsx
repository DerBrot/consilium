import { useState, type ReactNode } from "react";
import type { CardInfo } from "./flow.js";

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "–" : dateFormat.format(date);
}

interface WindowDotsProps {
  kind: string;
  collapsed: boolean;
  infoOpen: boolean;
  onClose(): void;
  onToggleCollapse(): void;
  onToggleInfo(): void;
}

/** Red, yellow and green window buttons: delete, collapse, details. */
export function WindowDots(props: WindowDotsProps) {
  return (
    <div className="window-dots nodrag">
      <button
        className="dot dot--red"
        aria-label={`Delete ${props.kind}`}
        title={`Delete ${props.kind}`}
        onClick={props.onClose}
      >
        <svg viewBox="0 0 10 10" aria-hidden="true">
          <path d="M3 3l4 4M7 3l-4 4" />
        </svg>
      </button>
      <button
        className="dot dot--yellow"
        aria-label={props.collapsed ? `Expand ${props.kind}` : `Collapse ${props.kind}`}
        title={props.collapsed ? `Expand ${props.kind}` : `Collapse ${props.kind}`}
        aria-expanded={!props.collapsed}
        onClick={props.onToggleCollapse}
      >
        <svg viewBox="0 0 10 10" aria-hidden="true">
          {props.collapsed ? <path d="M3 5h4M5 3v4" /> : <path d="M3 5h4" />}
        </svg>
      </button>
      <button
        className="dot dot--green"
        aria-label={`Show ${props.kind} details`}
        title={`Show ${props.kind} details`}
        aria-pressed={props.infoOpen}
        onClick={props.onToggleInfo}
      >
        <svg viewBox="0 0 10 10" aria-hidden="true">
          <path d="M5 4.5v3M5 2.6v.1" />
        </svg>
      </button>
    </div>
  );
}

export function useInfoToggle() {
  const [open, setOpen] = useState(false);
  return { infoOpen: open, toggleInfo: () => setOpen((o) => !o), closeInfo: () => setOpen(false) };
}

interface InfoPanelProps {
  rows: [string, ReactNode][];
  info: CardInfo;
  onClose(): void;
}

export function InfoPanel({ rows, info, onClose }: InfoPanelProps) {
  const all: [string, ReactNode][] = [
    ...rows,
    ["Area", info.areaTitle === null ? "None" : info.areaTitle || "Untitled area"],
    ["Connections", `${info.incoming} in · ${info.outgoing} out`],
  ];
  return (
    <div className="info-panel nodrag nowheel" role="dialog" aria-label="Details">
      <div className="info-panel-head">
        <span>Details</span>
        <button aria-label="Close details" onClick={onClose}>
          ×
        </button>
      </div>
      <dl>
        {all.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
