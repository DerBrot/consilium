import { useState, type FormEvent } from "react";
import type { MemberInfo, Project, ProjectDetail, ProjectRole, User } from "@consilium/shared";
import { api } from "../api.js";
import { initial, ROLE_HINTS, ROLE_LABELS } from "./labels.js";

interface Props {
  user: User;
  detail: ProjectDetail;
  onClose(): void;
  onMembers(members: MemberInfo[]): void;
  onRemoved(userId: string): void;
  onProject(project: Project): void;
  onLeft(): void;
}

const ROLES: ProjectRole[] = ["owner", "editor", "viewer"];

export function MembersPanel({
  user,
  detail,
  onClose,
  onMembers,
  onRemoved,
  onProject,
  onLeft,
}: Props) {
  const isOwner = detail.role === "owner";
  const base = `/api/projects/${detail.project.id}`;
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ProjectRole>("editor");
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(detail.project.name);
  const [description, setDescription] = useState(detail.project.description);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const run = async (action: () => Promise<void>) => {
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  };

  const add = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const { member } = await api<{ member: MemberInfo }>(`${base}/members`, {
        method: "POST",
        body: { email, role },
      });
      onMembers([...detail.members, member]);
      setEmail("");
    });
  };

  const changeRole = (m: MemberInfo, next: ProjectRole) =>
    run(async () => {
      const { member } = await api<{ member: MemberInfo }>(`${base}/members/${m.userId}`, {
        method: "PATCH",
        body: { role: next },
      });
      onMembers(detail.members.map((x) => (x.userId === m.userId ? member : x)));
    });

  const remove = (m: MemberInfo) =>
    run(async () => {
      await api(`${base}/members/${m.userId}`, { method: "DELETE" });
      if (m.userId === user.id) return onLeft();
      onMembers(detail.members.filter((x) => x.userId !== m.userId));
      onRemoved(m.userId);
    });

  const saveProject = () =>
    run(async () => {
      if (!name.trim()) return setName(detail.project.name);
      if (name === detail.project.name && description === detail.project.description) return;
      const { project } = await api<{ project: Project }>(base, {
        method: "PATCH",
        body: { name, description },
      });
      onProject(project);
    });

  const deleteProject = () =>
    run(async () => {
      await api(base, { method: "DELETE" });
      onLeft();
    });

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Project members"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
      >
        <div className="task-panel-head">
          <h2>{isOwner ? "Members & settings" : "Members"}</h2>
          <button className="icon-button" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <ul className="member-list" role="list">
          {detail.members.map((m) => (
            <li key={m.userId} className="member-row">
              <span className="avatar" aria-hidden="true">
                {initial(m.displayName)}
              </span>
              <span className="member-text">
                <strong>
                  {m.displayName}
                  {m.userId === user.id && <span className="muted"> (you)</span>}
                </strong>
                <span>{m.email}</span>
              </span>
              {isOwner ? (
                <select
                  aria-label={`Role of ${m.displayName}`}
                  value={m.role}
                  onChange={(e) => void changeRole(m, e.target.value as ProjectRole)}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              ) : (
                <span className={`role-chip role-chip--${m.role}`}>{ROLE_LABELS[m.role]}</span>
              )}
              {(isOwner || m.userId === user.id) && (
                <button
                  className="icon-button"
                  aria-label={m.userId === user.id ? "Leave project" : `Remove ${m.displayName}`}
                  title={m.userId === user.id ? "Leave project" : "Remove from project"}
                  onClick={() => void remove(m)}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>

        {isOwner && (
          <>
            <form className="add-member" onSubmit={add}>
              <h3>Add someone</h3>
              <p className="muted small">They need a Consilium account on this server.</p>
              <div className="add-member-row">
                <input
                  type="email"
                  aria-label="Email of the person to add"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <select
                  aria-label="Role for the new member"
                  value={role}
                  onChange={(e) => setRole(e.target.value as ProjectRole)}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
                <button className="button-primary" type="submit">
                  Add
                </button>
              </div>
              <ul className="role-hints" role="list">
                {ROLES.map((r) => (
                  <li key={r}>
                    <strong>{ROLE_LABELS[r]}:</strong> {ROLE_HINTS[r]}
                  </li>
                ))}
              </ul>
            </form>

            <section className="project-settings">
              <h3>Project</h3>
              <label className="field">
                <span>Name</span>
                <input
                  value={name}
                  maxLength={120}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={() => void saveProject()}
                />
              </label>
              <label className="field">
                <span>Description</span>
                <textarea
                  rows={3}
                  maxLength={5000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  onBlur={() => void saveProject()}
                />
              </label>
              {confirmDelete ? (
                <div className="danger-zone">
                  <p>Delete this project with all its folders and tasks? This can't be undone.</p>
                  <div className="button-row button-row--end">
                    <button className="button-ghost" onClick={() => setConfirmDelete(false)}>
                      Keep project
                    </button>
                    <button className="button-danger" onClick={() => void deleteProject()}>
                      Delete project
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className="link-button link-button--danger"
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete project…
                </button>
              )}
            </section>
          </>
        )}
      </aside>
    </div>
  );
}
