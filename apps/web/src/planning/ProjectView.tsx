import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  hasProjectRole,
  type Folder,
  type MemberInfo,
  type Project,
  type ProjectDetail,
  type Task,
  type User,
  type UpdateTaskRequest,
} from "@consilium/shared";
import { api } from "../api.js";
import { FolderTree, type FolderFilter } from "./FolderTree.js";
import { TaskList } from "./TaskList.js";
import { TaskPanel } from "./TaskPanel.js";
import { MembersPanel } from "./MembersPanel.js";
import { MonthCalendar, startOfMonth } from "./MonthCalendar.js";
import { useNotifications } from "../notifications/NotificationsProvider.js";

interface Props {
  user: User;
  projectId: string;
  initialTaskId?: string | undefined;
  onBack(): void;
}

type ViewMode = "list" | "calendar";

export function ProjectView({ user, projectId, initialTaskId, onBack }: Props) {
  const [detail, setDetail] = useState<ProjectDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FolderFilter>("all");
  const [openTaskId, setOpenTaskId] = useState<string | null>(initialTaskId ?? null);
  const [view, setView] = useState<ViewMode>("list");
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [showMembers, setShowMembers] = useState(false);
  const base = `/api/projects/${projectId}`;

  // Reload when a notification says someone else changed this project.
  const lastChange = useNotifications().items.find((n) => n.projectId === projectId)?.id;

  useEffect(() => {
    api<ProjectDetail>(`/api/projects/${projectId}`)
      .then(setDetail)
      .catch((e: Error) => setError(e.message));
  }, [projectId, lastChange]);

  /** Runs a change and shows its error, if any, above the project. */
  const run = useCallback(async (action: () => Promise<void>) => {
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  }, []);

  const patch = useCallback(
    (change: (d: ProjectDetail) => ProjectDetail) => setDetail((d) => (d ? change(d) : d)),
    [],
  );

  const actions = useMemo(
    () => ({
      createFolder: (name: string, parentId: string | null) =>
        run(async () => {
          const { folder } = await api<{ folder: Folder }>(`${base}/folders`, {
            method: "POST",
            body: { name, parentId },
          });
          patch((d) => ({ ...d, folders: [...d.folders, folder] }));
          setFilter(folder.id);
        }),
      renameFolder: (id: string, name: string) =>
        run(async () => {
          const { folder } = await api<{ folder: Folder }>(`${base}/folders/${id}`, {
            method: "PATCH",
            body: { name },
          });
          patch((d) => ({ ...d, folders: d.folders.map((f) => (f.id === id ? folder : f)) }));
        }),
      deleteFolder: (id: string) =>
        run(async () => {
          await api(`${base}/folders/${id}`, { method: "DELETE" });
          patch((d) => {
            // Subfolders are deleted too; their tasks become unsorted.
            const gone = new Set([id]);
            for (let grew = true; grew;) {
              grew = false;
              for (const f of d.folders) {
                if (f.parentId && gone.has(f.parentId) && !gone.has(f.id)) {
                  gone.add(f.id);
                  grew = true;
                }
              }
            }
            return {
              ...d,
              folders: d.folders.filter((f) => !gone.has(f.id)),
              tasks: d.tasks.map((t) =>
                t.folderId && gone.has(t.folderId) ? { ...t, folderId: null } : t,
              ),
            };
          });
          setFilter("all");
        }),
      createTask: (title: string, folderId: string | null) =>
        run(async () => {
          const { task } = await api<{ task: Task }>(`${base}/tasks`, {
            method: "POST",
            body: { title, folderId },
          });
          patch((d) => ({ ...d, tasks: [...d.tasks, task] }));
        }),
      updateTask: (id: string, change: UpdateTaskRequest) =>
        run(async () => {
          // Show the change right away; the server's answer replaces it.
          patch((d) => ({
            ...d,
            tasks: d.tasks.map((t) => (t.id === id ? ({ ...t, ...change } as Task) : t)),
          }));
          const { task } = await api<{ task: Task }>(`${base}/tasks/${id}`, {
            method: "PATCH",
            body: change,
          });
          patch((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === id ? task : t)) }));
        }),
      deleteTask: (id: string) =>
        run(async () => {
          await api(`${base}/tasks/${id}`, { method: "DELETE" });
          patch((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== id) }));
          setOpenTaskId(null);
        }),
      setMembers: (members: MemberInfo[]) => patch((d) => ({ ...d, members })),
      dropAssignee: (userId: string) =>
        patch((d) => ({
          ...d,
          tasks: d.tasks.map((t) => ({
            ...t,
            assigneeIds: t.assigneeIds.filter((a) => a !== userId),
          })),
        })),
      setProject: (project: Project) => patch((d) => ({ ...d, project })),
    }),
    [base, patch, run],
  );

  if (!detail) {
    return (
      <>
        <button className="back-link" onClick={onBack}>
          ← Projects
        </button>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : (
          <p className="muted">Loading project…</p>
        )}
      </>
    );
  }

  const canEdit = hasProjectRole(detail.role, "editor");
  const openTask = detail.tasks.find((t) => t.id === openTaskId) ?? null;
  const visibleTasks = detail.tasks.filter((t) =>
    filter === "all" ? true : filter === "unsorted" ? t.folderId === null : t.folderId === filter,
  );
  const folderName =
    filter === "all"
      ? "All tasks"
      : filter === "unsorted"
        ? "Unsorted"
        : (detail.folders.find((f) => f.id === filter)?.name ?? "Folder");

  return (
    <div className="project-view">
      <button className="back-link" onClick={onBack}>
        ← Projects
      </button>
      <header className="page-header page-header--row">
        <div>
          <h1>{detail.project.name}</h1>
          {detail.project.description && <p>{detail.project.description}</p>}
        </div>
        <button className="button-ghost" onClick={() => setShowMembers(true)}>
          <span className="avatar-stack" aria-hidden="true">
            {detail.members.slice(0, 3).map((m) => (
              <span key={m.userId} className="avatar avatar--tiny">
                {m.displayName.slice(0, 1).toUpperCase()}
              </span>
            ))}
          </span>
          {detail.role === "owner" ? "Members & settings" : "Members"}
        </button>
      </header>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="view-switch segmented" role="radiogroup" aria-label="View">
        {(["list", "calendar"] as const).map((v) => (
          <button key={v} role="radio" aria-checked={view === v} onClick={() => setView(v)}>
            {v === "list" ? "List" : "Calendar"}
          </button>
        ))}
      </div>

      <div className={`project-body${view === "calendar" ? " project-body--calendar" : ""}`}>
        {view === "list" ? (
          <>
            <FolderTree
              folders={detail.folders}
              tasks={detail.tasks}
              selected={filter}
              canEdit={canEdit}
              onSelect={setFilter}
              onCreate={actions.createFolder}
              onRename={actions.renameFolder}
              onDelete={actions.deleteFolder}
            />
            <TaskList
              title={folderName}
              tasks={visibleTasks}
              folders={detail.folders}
              members={detail.members}
              showFolder={filter === "all"}
              canEdit={canEdit}
              selectedId={openTaskId}
              onAdd={(title) =>
                actions.createTask(title, filter === "all" || filter === "unsorted" ? null : filter)
              }
              onOpen={setOpenTaskId}
              onStatus={(id, status) => actions.updateTask(id, { status })}
            />
          </>
        ) : (
          <div className="calendar-wrap">
            <MonthCalendar
              month={month}
              onMonth={setMonth}
              tasks={detail.tasks.map((t) => ({ ...t, canEdit }))}
              onOpen={(t) => setOpenTaskId(t.id)}
              onMove={(t, dueDate) => actions.updateTask(t.id, { dueDate })}
            />
            <p className="muted small">
              {detail.tasks.filter((t) => !t.dueDate).length} tasks without a due date are only in
              the list.
            </p>
          </div>
        )}
        {openTask && (
          <TaskPanel
            key={openTask.id}
            task={openTask}
            folders={detail.folders}
            members={detail.members}
            canEdit={canEdit}
            onChange={(change) => actions.updateTask(openTask.id, change)}
            onDelete={() => actions.deleteTask(openTask.id)}
            onClose={() => setOpenTaskId(null)}
          />
        )}
      </div>

      {showMembers && (
        <MembersPanel
          user={user}
          detail={detail}
          onClose={() => setShowMembers(false)}
          onMembers={actions.setMembers}
          onRemoved={actions.dropAssignee}
          onProject={actions.setProject}
          onLeft={onBack}
        />
      )}
    </div>
  );
}

/** Small inline form with one text field, used for new folders and tasks. */
export function InlineAdd({
  label,
  placeholder,
  onSubmit,
  onCancel,
  autoFocus,
}: {
  label: string;
  placeholder: string;
  onSubmit(value: string): void;
  onCancel?(): void;
  autoFocus?: boolean;
}) {
  const [value, setValue] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = value.trim();
    if (!text) return onCancel?.();
    onSubmit(text);
    setValue("");
  };
  return (
    <form className="inline-add" onSubmit={submit}>
      <input
        aria-label={label}
        placeholder={placeholder}
        value={value}
        maxLength={200}
        autoFocus={autoFocus}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onCancel?.()}
        onBlur={() => !value.trim() && onCancel?.()}
      />
    </form>
  );
}
