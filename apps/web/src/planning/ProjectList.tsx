import { useEffect, useState, type FormEvent } from "react";
import { canCreateProjects, type ProjectSummary, type User } from "@consilium/shared";
import { api } from "../api.js";
import { ROLE_LABELS } from "./labels.js";
import { useNotifications } from "../notifications/NotificationsProvider.js";

interface Props {
  user: User;
  onOpen(projectId: string): void;
  onOpenWhiteboard(): void;
}

export function ProjectList({ user, onOpen, onOpenWhiteboard }: Props) {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const mayCreate = canCreateProjects(user.systemRole);
  // Reload when someone adds this user to a project.
  const lastAdded = useNotifications().items.find((n) => n.kind === "addedToProject")?.id;

  useEffect(() => {
    api<{ projects: ProjectSummary[] }>("/api/projects")
      .then((r) => setProjects(r.projects))
      .catch((e: Error) => setError(e.message));
  }, [lastAdded]);

  return (
    <>
      <header className="page-header page-header--row">
        <div>
          <h1 id="planning-title">Planning</h1>
          <p>Plan projects together with your team.</p>
        </div>
        {mayCreate && projects && projects.length > 0 && !creating && (
          <button className="button-primary" onClick={() => setCreating(true)}>
            New project
          </button>
        )}
      </header>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!projects && !error && <p className="muted">Loading projects…</p>}

      {creating && (
        <NewProjectForm
          onCancel={() => setCreating(false)}
          onCreated={(p) => {
            setProjects((list) => [...(list ?? []), p]);
            setCreating(false);
            onOpen(p.id);
          }}
        />
      )}

      {projects && projects.length === 0 && !creating && (
        <section className="empty-state" aria-labelledby="planning-empty">
          <div className="empty-illustration" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <h2 id="planning-empty">No projects yet</h2>
          <p>
            {mayCreate
              ? "Create your first project, then sort its tasks into folders and assign them to your team."
              : "Projects you're added to will show up here. To start your own projects, ask an admin to give you the Project creator role."}
          </p>
          <div className="button-row">
            {mayCreate && (
              <button className="button-primary" onClick={() => setCreating(true)}>
                New project
              </button>
            )}
            <button
              className={mayCreate ? "button-ghost" : "button-primary"}
              onClick={onOpenWhiteboard}
            >
              Open whiteboard
            </button>
          </div>
        </section>
      )}

      {projects && projects.length > 0 && (
        <ul className="project-grid" aria-label="Projects">
          {projects.map((p) => (
            <li key={p.id}>
              <button className="project-card" onClick={() => onOpen(p.id)}>
                <span className="project-card-title">{p.name}</span>
                {p.description && <span className="project-card-desc">{p.description}</span>}
                <span className="project-card-meta">
                  <span>
                    {p.openTaskCount} open {p.openTaskCount === 1 ? "task" : "tasks"}
                  </span>
                  <span>
                    {p.memberCount} {p.memberCount === 1 ? "member" : "members"}
                  </span>
                  <span className={`role-chip role-chip--${p.role}`}>{ROLE_LABELS[p.role]}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function NewProjectForm({
  onCancel,
  onCreated,
}: {
  onCancel(): void;
  onCreated(project: ProjectSummary): void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError("Give your project a name.");
      return;
    }
    setBusy(true);
    try {
      const { project } = await api<{ project: ProjectSummary }>("/api/projects", {
        method: "POST",
        body: { name, description },
      });
      onCreated(project);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  };

  return (
    <form className="panel-card new-project" onSubmit={submit} aria-label="New project">
      <h2>New project</h2>
      <label className="field">
        <span>Name</span>
        <input autoFocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        <span>Description (optional)</span>
        <textarea
          rows={3}
          maxLength={5000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="button-row button-row--end">
        <button type="button" className="button-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="button-primary" disabled={busy}>
          Create project
        </button>
      </div>
    </form>
  );
}
