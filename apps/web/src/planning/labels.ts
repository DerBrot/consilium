import type { Folder, ProjectRole, TaskStatus } from "@consilium/shared";

export const ROLE_LABELS: Record<ProjectRole, string> = {
  owner: "Owner",
  editor: "Editor",
  viewer: "Viewer",
};

export const ROLE_HINTS: Record<ProjectRole, string> = {
  owner: "Manages members and the project",
  editor: "Creates and edits folders and tasks",
  viewer: "Can only look",
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To do",
  inProgress: "In progress",
  done: "Done",
};

export const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  todo: "inProgress",
  inProgress: "done",
  done: "todo",
};

/** "2027-01-15" → "15 Jan" (or with year when not this year). */
export function formatDue(date: string): string {
  const d = new Date(`${date}T00:00:00`);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export function isOverdue(date: string | null, done: boolean): boolean {
  if (!date || done) return false;
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return date < iso;
}

export const initial = (name: string) => name.slice(0, 1).toUpperCase();

/** Folder name with its parents, e.g. "Design / Logos". */
export function folderPath(folder: Folder, folders: Folder[]): string {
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
