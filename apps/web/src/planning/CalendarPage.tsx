import { useEffect, useState } from "react";
import type { CalendarTask, Task, User } from "@consilium/shared";
import { api } from "../api.js";
import {
  isoDate,
  monthGrid,
  MonthCalendar,
  startOfMonth,
  type CalendarItem,
} from "./MonthCalendar.js";
import { hasProjectRole } from "@consilium/shared";

interface Props {
  user: User;
  onOpenTask(projectId: string, taskId: string): void;
}

/** All due tasks from every project the user is in, by month. */
export function CalendarPage({ user, onOpenTask }: Props) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [tasks, setTasks] = useState<CalendarTask[] | null>(null);
  const [onlyMine, setOnlyMine] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const days = monthGrid(month);
    const from = isoDate(days[0]!);
    const to = isoDate(days[days.length - 1]!);
    let active = true;
    api<{ tasks: CalendarTask[] }>(`/api/calendar?from=${from}&to=${to}`)
      .then((r) => active && setTasks(r.tasks))
      .catch((e: Error) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [month]);

  const move = async (task: CalendarItem, dueDate: string) => {
    setError(null);
    const before = tasks;
    setTasks((list) => list?.map((t) => (t.id === task.id ? { ...t, dueDate } : t)) ?? null);
    try {
      await api<{ task: Task }>(`/api/projects/${task.projectId}/tasks/${task.id}`, {
        method: "PATCH",
        body: { dueDate },
      });
    } catch (e) {
      setTasks(before);
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  };

  const items: CalendarItem[] = (tasks ?? [])
    .filter((t) => !onlyMine || t.assigneeIds.includes(user.id))
    .map((t) => ({ ...t, canEdit: hasProjectRole(t.role, "editor") }));

  return (
    <>
      <header className="page-header page-header--row">
        <div>
          <h1>Calendar</h1>
          <p>Tasks from all your projects on their due dates. Drag a task to move it.</p>
        </div>
        <label className="toggle">
          <input
            type="checkbox"
            checked={onlyMine}
            onChange={(e) => setOnlyMine(e.target.checked)}
          />
          Only tasks assigned to me
        </label>
      </header>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <MonthCalendar
        month={month}
        onMonth={(m) => {
          setTasks(null);
          setMonth(m);
        }}
        tasks={items}
        showProject
        onOpen={(t) => onOpenTask(t.projectId, t.id)}
        onMove={(t, d) => void move(t, d)}
      />
      {tasks === null && !error && <p className="muted small">Loading tasks…</p>}
    </>
  );
}
