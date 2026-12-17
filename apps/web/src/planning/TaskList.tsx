import { useState } from "react";
import type { Folder, MemberInfo, Task, TaskStatus } from "@consilium/shared";
import { InlineAdd } from "./ProjectView.js";
import { formatDue, initial, isOverdue, NEXT_STATUS, STATUS_LABELS } from "./labels.js";

interface Props {
  title: string;
  tasks: Task[];
  folders: Folder[];
  members: MemberInfo[];
  showFolder: boolean;
  canEdit: boolean;
  selectedId: string | null;
  onAdd(title: string): void;
  onOpen(id: string): void;
  onStatus(id: string, status: TaskStatus): void;
}

export function TaskList(props: Props) {
  const { title, tasks, canEdit, onAdd } = props;
  const [showDone, setShowDone] = useState(false);
  const open = tasks.filter((t) => t.status !== "done");
  const done = tasks.filter((t) => t.status === "done");

  return (
    <section className="task-list" aria-label={`Tasks: ${title}`}>
      <h2 className="task-list-title">{title}</h2>
      {canEdit && (
        <InlineAdd label="New task" placeholder="+ Add a task and press Enter" onSubmit={onAdd} />
      )}
      {open.length === 0 && (
        <p className="muted task-empty">
          {done.length > 0 ? "Everything here is done. 🎉" : "No tasks here yet."}
        </p>
      )}
      <ul className="tasks" role="list">
        {open.map((t) => (
          <TaskRow key={t.id} task={t} {...props} />
        ))}
      </ul>
      {done.length > 0 && (
        <>
          <button
            className="done-toggle"
            aria-expanded={showDone}
            onClick={() => setShowDone((s) => !s)}
          >
            {showDone ? "▾" : "▸"} Done ({done.length})
          </button>
          {showDone && (
            <ul className="tasks tasks--done" role="list">
              {done.map((t) => (
                <TaskRow key={t.id} task={t} {...props} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function TaskRow({
  task,
  folders,
  members,
  showFolder,
  canEdit,
  selectedId,
  onOpen,
  onStatus,
}: Props & { task: Task }) {
  const folder = task.folderId ? folders.find((f) => f.id === task.folderId) : null;
  const assignees = members.filter((m) => task.assigneeIds.includes(m.userId));
  const overdue = isOverdue(task.dueDate, task.status === "done");
  return (
    <li className="task-row" aria-current={selectedId === task.id}>
      <button
        className={`status-dot status-dot--${task.status}`}
        aria-label={`${STATUS_LABELS[task.status]}. Mark as ${STATUS_LABELS[NEXT_STATUS[task.status]]}`}
        title={`${STATUS_LABELS[task.status]} → ${STATUS_LABELS[NEXT_STATUS[task.status]]}`}
        disabled={!canEdit}
        onClick={() => onStatus(task.id, NEXT_STATUS[task.status])}
      />
      <button className="task-open" onClick={() => onOpen(task.id)}>
        <span className="task-title">{task.title}</span>
        <span className="task-meta">
          {showFolder && folder && <span className="chip">{folder.name}</span>}
          {task.dueDate && (
            <span className={`chip${overdue ? " chip--late" : ""}`}>{formatDue(task.dueDate)}</span>
          )}
          {assignees.length > 0 && (
            <span
              className="avatar-stack"
              aria-label={`Assigned to ${assignees.map((a) => a.displayName).join(", ")}`}
            >
              {assignees.slice(0, 3).map((a) => (
                <span key={a.userId} className="avatar avatar--tiny" title={a.displayName}>
                  {initial(a.displayName)}
                </span>
              ))}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}
