import { useState, type DragEvent } from "react";
import type { Task } from "@consilium/shared";
import { STATUS_LABELS } from "./labels.js";

export interface CalendarItem extends Task {
  projectName?: string;
  canEdit: boolean;
}

interface Props {
  month: Date;
  onMonth(month: Date): void;
  tasks: CalendarItem[];
  showProject?: boolean;
  onOpen(task: CalendarItem): void;
  onMove(task: CalendarItem, dueDate: string): void;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const VISIBLE_PER_DAY = 3;
const DRAG_TYPE = "application/x-consilium-task";

/** "YYYY-MM-DD" of a local date. */
export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** The 42 days (6 weeks, Monday first) shown for a month. */
export function monthGrid(month: Date): Date[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7; // days since Monday
  return Array.from(
    { length: 42 },
    (_, i) => new Date(first.getFullYear(), first.getMonth(), 1 - offset + i),
  );
}

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

/** Month view with tasks on their due dates. Tasks can be dragged to another day. */
export function MonthCalendar({ month, onMonth, tasks, showProject, onOpen, onMove }: Props) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const today = isoDate(new Date());
  const days = monthGrid(month);
  const byDay = new Map<string, CalendarItem[]>();
  for (const t of tasks) {
    if (t.dueDate) byDay.set(t.dueDate, [...(byDay.get(t.dueDate) ?? []), t]);
  }
  const title = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  const drop = (event: DragEvent, day: string) => {
    event.preventDefault();
    setDropTarget(null);
    const id = event.dataTransfer.getData(DRAG_TYPE);
    const task = tasks.find((t) => t.id === id);
    if (task && task.dueDate !== day) onMove(task, day);
  };

  return (
    <section className="calendar" aria-label={`Calendar, ${title}`}>
      <header className="calendar-head">
        <h2>{title}</h2>
        <div className="calendar-nav">
          <button
            className="icon-button"
            aria-label="Previous month"
            onClick={() => onMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          >
            ‹
          </button>
          <button className="button-soft" onClick={() => onMonth(startOfMonth(new Date()))}>
            Today
          </button>
          <button
            className="icon-button"
            aria-label="Next month"
            onClick={() => onMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          >
            ›
          </button>
        </div>
      </header>
      <div className="calendar-grid" role="grid">
        {WEEKDAYS.map((d) => (
          <div key={d} className="calendar-weekday" role="columnheader">
            {d}
          </div>
        ))}
        {days.map((date) => {
          const day = isoDate(date);
          const items = byDay.get(day) ?? [];
          const open = expanded === day;
          const shown = open ? items : items.slice(0, VISIBLE_PER_DAY);
          const outside = date.getMonth() !== month.getMonth();
          return (
            <div
              key={day}
              role="gridcell"
              aria-label={date.toLocaleDateString(undefined, {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
              className={[
                "calendar-day",
                outside ? "is-outside" : "",
                day === today ? "is-today" : "",
                dropTarget === day ? "is-drop" : "",
              ].join(" ")}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
                e.preventDefault();
                setDropTarget(day);
              }}
              onDragLeave={() => setDropTarget((d) => (d === day ? null : d))}
              onDrop={(e) => drop(e, day)}
            >
              <span className="calendar-date">{date.getDate()}</span>
              <ul className="calendar-tasks" role="list">
                {shown.map((t) => (
                  <li key={t.id}>
                    <button
                      className={`calendar-task calendar-task--${t.status}`}
                      draggable={t.canEdit}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(DRAG_TYPE, t.id);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      title={`${t.title} · ${STATUS_LABELS[t.status]}${t.projectName ? ` · ${t.projectName}` : ""}`}
                      onClick={() => onOpen(t)}
                    >
                      <span
                        className={`status-dot status-dot--mini status-dot--${t.status}`}
                        aria-hidden="true"
                      />
                      <span className="calendar-task-text">
                        <span className="calendar-task-title">{t.title}</span>
                        {showProject && t.projectName && (
                          <span className="calendar-task-project">{t.projectName}</span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {items.length > VISIBLE_PER_DAY && (
                <button className="calendar-more" onClick={() => setExpanded(open ? null : day)}>
                  {open ? "Show less" : `+${items.length - VISIBLE_PER_DAY} more`}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
