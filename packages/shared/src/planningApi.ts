import { z } from "zod";
import { Id } from "./ids.js";
import {
  Folder,
  Notification,
  Project,
  ProjectMember,
  ProjectRole,
  Task,
  TaskStatus,
  type ProjectRole as ProjectRoleType,
} from "./planning.js";

/** Request and response shapes of the planning API. */

const name = z.string().trim().min(1).max(120);
const description = z.string().max(5000);
const taskTitle = z.string().trim().min(1).max(200);
const taskDescription = z.string().max(20000);
const dueDate = z.iso.date().nullable();
const email = z
  .email()
  .max(254)
  .transform((e) => e.trim().toLowerCase());

export const CreateProjectRequest = z.object({ name, description: description.default("") });
export type CreateProjectRequest = z.input<typeof CreateProjectRequest>;

export const UpdateProjectRequest = z.object({ name, description }).partial();
export type UpdateProjectRequest = z.infer<typeof UpdateProjectRequest>;

export const AddMemberRequest = z.object({ email, role: ProjectRole });
export type AddMemberRequest = z.input<typeof AddMemberRequest>;

export const UpdateMemberRequest = z.object({ role: ProjectRole });
export type UpdateMemberRequest = z.infer<typeof UpdateMemberRequest>;

export const CreateFolderRequest = z.object({ name, parentId: Id.nullable().default(null) });
export type CreateFolderRequest = z.input<typeof CreateFolderRequest>;

export const UpdateFolderRequest = z.object({ name, parentId: Id.nullable() }).partial();
export type UpdateFolderRequest = z.infer<typeof UpdateFolderRequest>;

export const CreateTaskRequest = z.object({
  title: taskTitle,
  description: taskDescription.default(""),
  folderId: Id.nullable().default(null),
  status: TaskStatus.default("todo"),
  dueDate: dueDate.default(null),
  assigneeIds: z.array(Id).max(100).default([]),
});
export type CreateTaskRequest = z.input<typeof CreateTaskRequest>;

export const UpdateTaskRequest = z
  .object({
    title: taskTitle,
    description: taskDescription,
    folderId: Id.nullable(),
    status: TaskStatus,
    dueDate,
    assigneeIds: z.array(Id).max(100),
    position: z.number().int().nonnegative(),
  })
  .partial();
export type UpdateTaskRequest = z.infer<typeof UpdateTaskRequest>;

/** A project as shown in the project list. */
export const ProjectSummary = Project.extend({
  role: ProjectRole,
  memberCount: z.number().int(),
  openTaskCount: z.number().int(),
});
export type ProjectSummary = z.infer<typeof ProjectSummary>;

export const MemberInfo = ProjectMember.extend({
  displayName: z.string(),
  email: z.string(),
});
export type MemberInfo = z.infer<typeof MemberInfo>;

/** Everything needed to show one project. */
export const ProjectDetail = z.object({
  project: Project,
  role: ProjectRole,
  members: z.array(MemberInfo),
  folders: z.array(Folder),
  tasks: z.array(Task),
});
export type ProjectDetail = z.infer<typeof ProjectDetail>;

const RANK: Record<ProjectRoleType, number> = { viewer: 0, editor: 1, owner: 2 };

/** Whether `role` includes everything `needed` may do (owner > editor > viewer). */
export function hasProjectRole(role: ProjectRoleType, needed: ProjectRoleType): boolean {
  return RANK[role] >= RANK[needed];
}

/** A task with a due date, as shown in the calendar across all of a user's projects. */
export const CalendarTask = Task.extend({
  projectName: z.string(),
  role: ProjectRole,
});
export type CalendarTask = z.infer<typeof CalendarTask>;

export const CalendarQuery = z
  .object({ from: z.iso.date(), to: z.iso.date() })
  .refine((q) => q.from <= q.to, "from must not be after to")
  .refine(
    (q) => Date.parse(q.to) - Date.parse(q.from) <= 62 * 24 * 60 * 60 * 1000,
    "The range can be at most 62 days",
  );
export type CalendarQuery = z.infer<typeof CalendarQuery>;

/** Task fields whose change is reported to the task's assignees. */
export const NotifiedTaskChange = z.enum(["title", "status", "dueDate", "description", "folder"]);
export type NotifiedTaskChange = z.infer<typeof NotifiedTaskChange>;

/** A notification with the names needed to show it. */
export const NotificationView = Notification.extend({
  actorName: z.string(),
  projectName: z.string(),
  taskTitle: z.string().nullable(),
  changes: z.array(NotifiedTaskChange),
});
export type NotificationView = z.infer<typeof NotificationView>;

export const NotificationList = z.object({
  notifications: z.array(NotificationView),
  unread: z.number().int(),
});
export type NotificationList = z.infer<typeof NotificationList>;

/**
 * Files are uploaded as the raw request body (`application/octet-stream`). The file name goes in
 * this header, URI-encoded, and the file's own type in `FILE_TYPE_HEADER`.
 */
export const FILE_NAME_HEADER = "x-file-name";
export const FILE_TYPE_HEADER = "x-file-type";

/** Only these types are ever shown inline; every other file can only be downloaded. */
export const INLINE_IMAGE_TYPES: readonly string[] = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
];
