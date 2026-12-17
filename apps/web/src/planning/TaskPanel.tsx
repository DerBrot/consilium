import { useState } from "react";
import type { Folder, MemberInfo, Task, TaskStatus, UpdateTaskRequest } from "@consilium/shared";
import { initial, STATUS_LABELS } from "./labels.js";

interface Props {
  task: Task;
  folders: Folder[];
  members: MemberInfo[];
  canEdit: boolean;
  onChange(change: UpdateTaskRequest): void;
  onDelete(): void;
  onClose(): void;
}

const STATUSES: TaskStatus[] = ["todo", "inProgress", "done"];

/** Details of one task. Text fields save when they lose focus. */
export function TaskPanel({ task, folders, members, canEdit, onChange, onDelete, onClose }: Props) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const toggleAssignee = (userId: string) => {
    const next = task.assigneeIds.includes(userId)
      ? task.assigneeIds.filter((id) => id !== userId)
      : [...task.assigneeIds, userId];
    onChange({ assigneeIds: next });
  };

  return (
    <aside className="task-panel" aria-label="Task details">
      <div className="task-panel-head">
        <span className="muted small">Task</span>
        <button className="icon-button" aria-label="Close task" onClick={onClose}>
          ×
        </button>
      </div>
      <textarea
        className="task-panel-title"
        aria-label="Task title"
        rows={1}
        maxLength={200}
        value={title}
        readOnly={!canEdit}
        onChange={(e) => setTitle(e.target.value.replace(/\n/g, " "))}
        onBlur={() => {
          const next = title.trim();
          if (next && next !== task.title) onChange({ title: next });
          else setTitle(task.title);
        }}
      />

      <div className="field">
        <span>Status</span>
        <div className="segmented" role="radiogroup" aria-label="Status">
          {STATUSES.map((s) => (
            <button
              key={s}
              role="radio"
              aria-checked={task.status === s}
              disabled={!canEdit}
              onClick={() => onChange({ status: s })}
            >
              {STATUS_LABELS[s]}
            </button>
          ))}
        </div>
      </div>

      <div className="field-row">
        <label className="field">
          <span>Due date</span>
          <input
            type="date"
            value={task.dueDate ?? ""}
            disabled={!canEdit}
            onChange={(e) => onChange({ dueDate: e.target.value || null })}
          />
        </label>
        <label className="field">
          <span>Folder</span>
          <select
            value={task.folderId ?? ""}
            disabled={!canEdit}
            onChange={(e) => onChange({ folderId: e.target.value || null })}
          >
            <option value="">Unsorted</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {folderPath(f, folders)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="field assignees">
        <legend>Assigned to</legend>
        {members.map((m) => (
          <label key={m.userId} className="assignee">
            <input
              type="checkbox"
              checked={task.assigneeIds.includes(m.userId)}
              disabled={!canEdit}
              onChange={() => toggleAssignee(m.userId)}
            />
            <span className="avatar avatar--tiny" aria-hidden="true">
              {initial(m.displayName)}
            </span>
            {m.displayName}
          </label>
        ))}
      </fieldset>

      <label className="field">
        <span>Description</span>
        <textarea
          rows={6}
          maxLength={20000}
          placeholder={canEdit ? "Add details…" : ""}
          value={description}
          readOnly={!canEdit}
          onChange={(e) => setDescription(e.target.value)}
          onBlur={() => description !== task.description && onChange({ description })}
        />
      </label>

      <p className="muted small">Created {new Date(task.createdAt).toLocaleString()}</p>

      {canEdit &&
        (confirmDelete ? (
          <div className="button-row button-row--end">
            <button className="button-ghost" onClick={() => setConfirmDelete(false)}>
              Keep
            </button>
            <button className="button-danger" onClick={onDelete}>
              Delete task
            </button>
          </div>
        ) : (
          <button
            className="link-button link-button--danger"
            onClick={() => setConfirmDelete(true)}
          >
            Delete task…
          </button>
        ))}
    </aside>
  );
}

function folderPath(folder: Folder, folders: Folder[]): string {
  const names = [folder.name];
  for (
    let parent = folders.find((f) => f.id === folder.parentId);
    parent && names.length < 10;
    parent = folders.find((f) => f.id === parent!.parentId)
  ) {
    names.unshift(parent.name);
  }
  return names.join(" / ");
}
