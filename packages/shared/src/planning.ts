import { z } from "zod";
import { Id, Timestamp } from "./ids.js";

/**
 * Planning data lives on the server (see docs/architecture.md).
 * Users with the `projectCreator` system role may create projects.
 */
export const SystemRole = z.enum(["admin", "projectCreator", "member"]);
export type SystemRole = z.infer<typeof SystemRole>;

export const User = z.object({
  id: Id,
  email: z.email(),
  displayName: z.string().trim().min(1).max(80),
  systemRole: SystemRole,
  emailNotifications: z.boolean(),
  createdAt: Timestamp,
});
export type User = z.infer<typeof User>;

export const ProjectRole = z.enum(["owner", "editor", "viewer"]);
export type ProjectRole = z.infer<typeof ProjectRole>;

export const Project = z.object({
  id: Id,
  name: z.string().trim().min(1).max(120),
  description: z.string().max(5000).default(""),
  createdBy: Id,
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type Project = z.infer<typeof Project>;

export const ProjectMember = z.object({
  projectId: Id,
  userId: Id,
  role: ProjectRole,
  addedAt: Timestamp,
});
export type ProjectMember = z.infer<typeof ProjectMember>;

/** Folders can be nested to sort tasks inside a project. */
export const Folder = z.object({
  id: Id,
  projectId: Id,
  parentId: Id.nullable(),
  name: z.string().trim().min(1).max(120),
  position: z.number().int().nonnegative(),
});
export type Folder = z.infer<typeof Folder>;

export const TaskStatus = z.enum(["todo", "inProgress", "done"]);
export type TaskStatus = z.infer<typeof TaskStatus>;

export const Task = z.object({
  id: Id,
  projectId: Id,
  folderId: Id.nullable(),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(20000).default(""),
  status: TaskStatus,
  assigneeIds: z.array(Id).default([]),
  dueDate: z.iso.date().nullable(),
  position: z.number().int().nonnegative(),
  createdBy: Id,
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type Task = z.infer<typeof Task>;

export const Attachment = z.object({
  id: Id,
  taskId: Id,
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(255),
  sizeBytes: z.number().int().nonnegative(),
  uploadedBy: Id,
  createdAt: Timestamp,
});
export type Attachment = z.infer<typeof Attachment>;

export const NotificationKind = z.enum(["taskAssigned", "taskUpdated", "addedToProject"]);
export type NotificationKind = z.infer<typeof NotificationKind>;

export const Notification = z.object({
  id: Id,
  userId: Id,
  kind: NotificationKind,
  projectId: Id,
  taskId: Id.nullable(),
  actorId: Id,
  readAt: Timestamp.nullable(),
  createdAt: Timestamp,
});
export type Notification = z.infer<typeof Notification>;
