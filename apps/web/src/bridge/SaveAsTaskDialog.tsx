import { useEffect, useId, useState } from "react";
import {
  hasProjectRole,
  type FileNode,
  type ProjectDetail,
  type ProjectSummary,
  type Task,
} from "@consilium/shared";
import { api } from "../api.js";
import { formatBytes } from "../format.js";
import { uploadAttachment } from "../planning/attachments.js";
import { folderPath, initial } from "../planning/labels.js";
import type { TaskDraft } from "./draft.js";

const LAST_PROJECT_KEY = "consilium:last-task-project";

interface Props {
  draft: TaskDraft;
  loadFile(blobKey: string): Promise<Blob | undefined>;
  onClose(): void;
}

type Phase =
  | { step: "edit" }
  | { step: "saving"; message: string }
  | { step: "done"; task: Task; projectName: string; failed: string[] };

/**
 * Copies something from the private whiteboard into a project. It shows exactly what will be
 * sent and to which project, and nothing leaves the browser before "Create task".
 */
export function SaveAsTaskDialog({ draft, loadFile, onClose }: Props) {
  const titleId = useId();
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [projectId, setProjectId] = useState("");
  const [detail, setDetail] = useState<ProjectDetail | null>(null);
  const [folderId, setFolderId] = useState("");
  const [title, setTitle] = useState(draft.title);
  const [description, setDescription] = useState(draft.description);
  const [dueDate, setDueDate] = useState("");
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [fileIds, setFileIds] = useState<string[]>(draft.files.map((f) => f.id));
  const [phase, setPhase] = useState<Phase>({ step: "edit" });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<{ projects: ProjectSummary[] }>("/api/projects").then(
      ({ projects: all }) => {
        if (cancelled) return;
        const writable = all.filter((p) => hasProjectRole(p.role, "editor"));
        setProjects(writable);
        const last = localStorage.getItem(LAST_PROJECT_KEY);
        setProjectId(writable.find((p) => p.id === last)?.id ?? writable[0]?.id ?? "");
      },
      (e: Error) => {
        if (cancelled) return;
        setProjects([]);
        setError(e.message);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    api<ProjectDetail>(`/api/projects/${projectId}`).then(
      (d) => {
        if (cancelled) return;
        setDetail(d);
        setFolderId("");
        setAssigneeIds([]);
      },
      (e: Error) => !cancelled && setError(e.message),
    );
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && phase.step !== "saving") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, phase.step]);

  const files = draft.files.filter((f) => fileIds.includes(f.id));
  const totalBytes = files.reduce((sum, f) => sum + f.sizeBytes, 0);
  const project = projects?.find((p) => p.id === projectId);
  const ready = !!project && detail?.project.id === projectId && title.trim().length > 0;

  const create = async () => {
    if (!project || !ready) return;
    setError(null);
    setPhase({ step: "saving", message: "Creating task…" });
    let task: Task;
    try {
      ({ task } = await api<{ task: Task }>(`/api/projects/${project.id}/tasks`, {
        method: "POST",
        body: {
          title: title.trim(),
          description,
          folderId: folderId || null,
          dueDate: dueDate || null,
          assigneeIds,
        },
      }));
    } catch (e) {
      setError((e as Error).message);
      setPhase({ step: "edit" });
      return;
    }
    localStorage.setItem(LAST_PROJECT_KEY, project.id);
    const failed: string[] = [];
    for (const [i, file] of files.entries()) {
      setPhase({ step: "saving", message: `Uploading file ${i + 1} of ${files.length}…` });
      try {
        const blob = await loadFile(file.blobKey);
        if (!blob) throw new Error("missing");
        await uploadAttachment(project.id, task.id, blob, file.fileName);
      } catch {
        failed.push(file.fileName);
      }
    }
    setPhase({ step: "done", task, projectName: project.name, failed });
  };

  const toggle = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && phase.step === "edit") onClose();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        {phase.step === "done" ? (
          <>
            <h2 id={titleId}>Task created</h2>
            <p>
              <strong>{phase.task.title}</strong> is now in <strong>{phase.projectName}</strong>.
              Your whiteboard is unchanged.
            </p>
            {phase.failed.length > 0 && (
              <p className="form-error">
                These files could not be attached: {phase.failed.join(", ")}. You can add them in
                the task.
              </p>
            )}
            <div className="button-row button-row--end">
              <button className="button-ghost" onClick={onClose}>
                Done
              </button>
              <a
                className="button-primary"
                href={`#project=${phase.task.projectId}&task=${phase.task.id}`}
                onClick={onClose}
              >
                Open task
              </a>
            </div>
          </>
        ) : (
          <form
            className="modal-form"
            onSubmit={(e) => {
              e.preventDefault();
              void create();
            }}
          >
            <h2 id={titleId}>Save as task</h2>
            {projects === null ? (
              <p className="muted">Loading your projects…</p>
            ) : projects.length === 0 ? (
              <p className="muted">
                You can only save tasks in projects where you are an owner or editor. Create a
                project in Planning, or ask a project owner to add you.
              </p>
            ) : (
              <>
                <div className="field-row">
                  <label className="field">
                    <span>Project</span>
                    <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Folder</span>
                    <select value={folderId} onChange={(e) => setFolderId(e.target.value)}>
                      <option value="">Unsorted</option>
                      {(detail?.folders ?? []).map((f) => (
                        <option key={f.id} value={f.id}>
                          {folderPath(f, detail!.folders)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="field">
                  <span>Title</span>
                  <input
                    value={title}
                    maxLength={200}
                    required
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Description</span>
                  <textarea
                    rows={5}
                    maxLength={20000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </label>
                <div className="field-row">
                  <label className="field">
                    <span>Due date</span>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                    />
                  </label>
                  <fieldset className="field assignees">
                    <legend>Assign to</legend>
                    {(detail?.members ?? []).map((m) => (
                      <label key={m.userId} className="assignee">
                        <input
                          type="checkbox"
                          checked={assigneeIds.includes(m.userId)}
                          onChange={() => setAssigneeIds((l) => toggle(l, m.userId))}
                        />
                        <span className="avatar avatar--tiny" aria-hidden="true">
                          {initial(m.displayName)}
                        </span>
                        {m.displayName}
                      </label>
                    ))}
                  </fieldset>
                </div>
                {draft.files.length > 0 && (
                  <fieldset className="field assignees">
                    <legend>Attach files</legend>
                    {draft.files.map((f: FileNode) => (
                      <label key={f.id} className="assignee">
                        <input
                          type="checkbox"
                          checked={fileIds.includes(f.id)}
                          onChange={() => setFileIds((l) => toggle(l, f.id))}
                        />
                        {f.fileName}
                        <span className="muted small">{formatBytes(f.sizeBytes)}</span>
                      </label>
                    ))}
                  </fieldset>
                )}
                {project && (
                  <div className="send-notice" role="note">
                    <strong>This leaves your private whiteboard.</strong>{" "}
                    {files.length > 0
                      ? `The title, description and ${files.length === 1 ? "1 file" : `${files.length} files`} (${formatBytes(totalBytes)})`
                      : "The title and description"}{" "}
                    will be copied to the server, into <strong>{project.name}</strong>, where{" "}
                    {project.memberCount === 1 ? "only you" : `all ${project.memberCount} members`}{" "}
                    can see them. Your whiteboard itself stays private and unchanged.
                  </div>
                )}
              </>
            )}
            {error && <p className="form-error">{error}</p>}
            <div className="button-row button-row--end">
              <button
                type="button"
                className="button-ghost"
                disabled={phase.step === "saving"}
                onClick={onClose}
              >
                Cancel
              </button>
              <button className="button-primary" disabled={!ready || phase.step === "saving"}>
                {phase.step === "saving" ? phase.message : "Create task"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
