import type { NotificationView, NotifiedTaskChange } from "@consilium/shared";

const CHANGE_LABELS: Record<NotifiedTaskChange, string> = {
  title: "the title",
  status: "the status",
  dueDate: "the due date",
  description: "the description",
  folder: "the folder",
};

function list(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** One sentence describing a notification, e.g. "Ada assigned you to “Draft logo”". */
export function describe(n: NotificationView): string {
  const task = `“${n.taskTitle ?? "a task"}”`;
  switch (n.kind) {
    case "taskAssigned":
      return `${n.actorName} assigned you to ${task}`;
    case "taskUpdated":
      return `${n.actorName} changed ${list(n.changes.map((c) => CHANGE_LABELS[c]))} of ${task}`;
    case "addedToProject":
      return `${n.actorName} added you to ${n.projectName}`;
  }
}

/** "just now", "5 min ago", "3 h ago", "2 d ago", or a date. */
export function timeAgo(iso: string, now = Date.now()): string {
  const minutes = Math.round((now - Date.parse(iso)) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(iso).toLocaleDateString();
}
