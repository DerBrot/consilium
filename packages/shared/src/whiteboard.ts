import { z } from "zod";
import { Id, Timestamp } from "./ids.js";

/**
 * Whiteboard data never leaves the user's browser (IndexedDB + OPFS).
 * Only when the user explicitly saves something as a task is a copy sent to the server.
 */
export const Point = z.object({ x: z.number(), y: z.number() });
export type Point = z.infer<typeof Point>;

export const Size = z.object({ width: z.number().positive(), height: z.number().positive() });
export type Size = z.infer<typeof Size>;

const NodeBase = z.object({
  id: Id,
  boardId: Id,
  /** The area (group) that contains this node, if any. */
  areaId: Id.nullable(),
  /** Top-left corner, relative to the containing area if `areaId` is set, else to the board. */
  position: Point,
  /** Size when expanded. A collapsed card only shows its header. */
  size: Size,
  collapsed: z.boolean().default(false),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});

export const NoteNode = NodeBase.extend({
  kind: z.literal("note"),
  title: z.string().max(200).default(""),
  /** Rich text document (TipTap/ProseMirror JSON). */
  content: z.unknown(),
  color: z.string().max(32).nullable(),
});
export type NoteNode = z.infer<typeof NoteNode>;

export const FileNode = NodeBase.extend({
  kind: z.literal("file"),
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(255),
  sizeBytes: z.number().int().nonnegative(),
  /** Key of the file's bytes in the browser's local file store. */
  blobKey: z.string().min(1),
});
export type FileNode = z.infer<typeof FileNode>;

export const BoardNode = z.discriminatedUnion("kind", [NoteNode, FileNode]);
export type BoardNode = z.infer<typeof BoardNode>;

/** A collapsible area, like a comment box in a node graph editor. */
export const Area = z.object({
  id: Id,
  boardId: Id,
  parentAreaId: Id.nullable(),
  title: z.string().max(200),
  color: z.string().max(32).nullable(),
  /** Top-left corner, relative to the parent area if `parentAreaId` is set, else to the board. */
  position: Point,
  /** Size when expanded. A collapsed area only shows its header. */
  size: Size,
  collapsed: z.boolean().default(false),
});
export type Area = z.infer<typeof Area>;

export const Connection = z.object({
  id: Id,
  boardId: Id,
  sourceId: Id,
  targetId: Id,
  label: z.string().max(200).default(""),
});
export type Connection = z.infer<typeof Connection>;

export const Board = z.object({
  id: Id,
  name: z.string().trim().min(1).max(120),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type Board = z.infer<typeof Board>;

/** The bytes of a file node, base64-encoded, as stored in a backup. */
export const ExportedFile = z.object({
  blobKey: z.string().min(1),
  mimeType: z.string().min(1).max(255),
  dataBase64: z.string(),
});
export type ExportedFile = z.infer<typeof ExportedFile>;

/**
 * Format of the backup file a user can export and import.
 * Version 1 had no file contents; version 2 adds them.
 */
export const BoardExport = z.object({
  format: z.literal("consilium-board"),
  version: z.union([z.literal(1), z.literal(2)]),
  board: Board,
  nodes: z.array(BoardNode),
  areas: z.array(Area),
  connections: z.array(Connection),
  files: z.array(ExportedFile).default([]),
});
export type BoardExport = z.infer<typeof BoardExport>;
