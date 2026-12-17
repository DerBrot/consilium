import type { FastifyInstance } from "fastify";
import { and, asc, count, eq } from "drizzle-orm";
import {
  FILE_NAME_HEADER,
  FILE_TYPE_HEADER,
  INLINE_IMAGE_TYPES,
  type Attachment,
} from "@consilium/shared";
import type { Db } from "../db/index.js";
import { attachments, tasks } from "../db/schema.js";
import { projectAccess, type Params } from "../projects/access.js";

/** At most this many files per task. */
export const MAX_ATTACHMENTS_PER_TASK = 20;

const MIME_TYPE = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,126}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,126}$/;

type AttachmentRow = typeof attachments.$inferSelect;

const toAttachment = (a: Omit<AttachmentRow, "data">): Attachment => ({
  id: a.id,
  taskId: a.taskId,
  fileName: a.fileName,
  mimeType: a.mimeType,
  sizeBytes: a.sizeBytes,
  uploadedBy: a.uploadedBy,
  createdAt: a.createdAt.toISOString(),
});

/** Cleans a file name from a header: no paths, no control characters, at most 255 characters. */
export function cleanFileName(raw: string | undefined): string | null {
  if (!raw) return null;
  let name: string;
  try {
    name = decodeURIComponent(raw);
  } catch {
    return null;
  }
  // eslint-disable-next-line no-control-regex
  name = (name.split(/[\\/]/).at(-1) ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!name || name === "." || name === "..") return null;
  return name.slice(0, 255);
}

/** `Content-Disposition` that always downloads, with a plain fallback and the UTF-8 name. */
function disposition(fileName: string): string {
  const fallback = fileName.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

/**
 * Files attached to tasks. They are stored in the database, so a backup of the database is a
 * backup of everything. Members can list and download them; editors can add and delete them.
 */
export async function attachmentRoutes(app: FastifyInstance, opts: { db: Db; maxBytes: number }) {
  const { db, maxBytes } = opts;
  const access = projectAccess(db);

  // Raw uploads only in this plugin; everywhere else only JSON is accepted.
  app.addContentTypeParser(
    "application/octet-stream",
    { parseAs: "buffer", bodyLimit: maxBytes },
    (_request, body, done) => done(null, body),
  );

  async function taskInProject(projectId: string, taskId: string): Promise<boolean> {
    const [row] = await db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.id, taskId), eq(tasks.projectId, projectId)));
    return !!row;
  }

  const base = "/api/projects/:id/tasks/:taskId/attachments";
  const listColumns = {
    id: attachments.id,
    taskId: attachments.taskId,
    fileName: attachments.fileName,
    mimeType: attachments.mimeType,
    sizeBytes: attachments.sizeBytes,
    uploadedBy: attachments.uploadedBy,
    createdAt: attachments.createdAt,
  };

  app.get<{ Params: Params }>(base, async (request, reply) => {
    const ok = await access(request, reply, "viewer");
    if (!ok) return reply;
    const taskId = request.params.taskId!;
    if (!(await taskInProject(ok.projectId, taskId))) {
      return reply.code(404).send({ error: "Task not found" });
    }
    const rows = await db
      .select(listColumns)
      .from(attachments)
      .where(eq(attachments.taskId, taskId))
      .orderBy(asc(attachments.createdAt));
    return { attachments: rows.map(toAttachment) };
  });

  app.post<{ Params: Params }>(base, { bodyLimit: maxBytes }, async (request, reply) => {
    const ok = await access(request, reply, "editor");
    if (!ok) return reply;
    const taskId = request.params.taskId!;
    if (!(await taskInProject(ok.projectId, taskId))) {
      return reply.code(404).send({ error: "Task not found" });
    }
    const body = request.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      return reply.code(400).send({ error: "The file is empty" });
    }
    const fileName = cleanFileName(request.headers[FILE_NAME_HEADER] as string | undefined);
    if (!fileName) return reply.code(400).send({ error: "The file needs a name" });
    const rawType = String(request.headers[FILE_TYPE_HEADER] ?? "").toLowerCase();
    const mimeType = MIME_TYPE.test(rawType) ? rawType : "application/octet-stream";

    const [existing] = await db
      .select({ n: count() })
      .from(attachments)
      .where(eq(attachments.taskId, taskId));
    if ((existing?.n ?? 0) >= MAX_ATTACHMENTS_PER_TASK) {
      return reply
        .code(400)
        .send({ error: `A task can have at most ${MAX_ATTACHMENTS_PER_TASK} files` });
    }
    const [row] = await db
      .insert(attachments)
      .values({
        taskId,
        fileName,
        mimeType,
        sizeBytes: body.length,
        data: body,
        uploadedBy: request.user!.id,
      })
      .returning(listColumns);
    return reply.code(201).send({ attachment: toAttachment(row!) });
  });

  app.get<{ Params: Params }>(`${base}/:attachmentId`, async (request, reply) => {
    const ok = await access(request, reply, "viewer");
    if (!ok) return reply;
    const [row] = await db
      .select({ file: attachments })
      .from(attachments)
      .innerJoin(tasks, eq(tasks.id, attachments.taskId))
      .where(
        and(
          eq(attachments.id, request.params.attachmentId!),
          eq(attachments.taskId, request.params.taskId!),
          eq(tasks.projectId, ok.projectId),
        ),
      );
    if (!row) return reply.code(404).send({ error: "File not found" });
    const { file } = row;
    // Images may be shown inline by the app; everything else is opaque bytes. In both cases the
    // browser is told to download, never to render the file as a page.
    const type = INLINE_IMAGE_TYPES.includes(file.mimeType)
      ? file.mimeType
      : "application/octet-stream";
    return reply
      .header("content-type", type)
      .header("content-disposition", disposition(file.fileName))
      .header("content-security-policy", "default-src 'none'; sandbox")
      .header("cache-control", "private, no-store")
      .header("x-content-type-options", "nosniff")
      .send(file.data);
  });

  app.delete<{ Params: Params }>(`${base}/:attachmentId`, async (request, reply) => {
    const ok = await access(request, reply, "editor");
    if (!ok) return reply;
    if (!(await taskInProject(ok.projectId, request.params.taskId!))) {
      return reply.code(404).send({ error: "Task not found" });
    }
    const deleted = await db
      .delete(attachments)
      .where(
        and(
          eq(attachments.id, request.params.attachmentId!),
          eq(attachments.taskId, request.params.taskId!),
        ),
      )
      .returning({ id: attachments.id });
    if (deleted.length === 0) return reply.code(404).send({ error: "File not found" });
    return { ok: true };
  });
}
