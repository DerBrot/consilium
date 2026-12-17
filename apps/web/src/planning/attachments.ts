import {
  CSRF_HEADER,
  FILE_NAME_HEADER,
  FILE_TYPE_HEADER,
  type Attachment,
} from "@consilium/shared";
import { api, ApiError } from "../api.js";

export const attachmentsUrl = (projectId: string, taskId: string) =>
  `/api/projects/${projectId}/tasks/${taskId}/attachments`;

export const attachmentUrl = (a: Attachment, projectId: string) =>
  `${attachmentsUrl(projectId, a.taskId)}/${a.id}`;

export async function listAttachments(projectId: string, taskId: string): Promise<Attachment[]> {
  const r = await api<{ attachments: Attachment[] }>(attachmentsUrl(projectId, taskId));
  return r.attachments;
}

/** Uploads one file as the raw request body. */
export async function uploadAttachment(
  projectId: string,
  taskId: string,
  file: Blob,
  fileName: string,
): Promise<Attachment> {
  let response: Response;
  try {
    response = await fetch(attachmentsUrl(projectId, taskId), {
      method: "POST",
      credentials: "same-origin",
      headers: {
        [CSRF_HEADER]: "1",
        "content-type": "application/octet-stream",
        [FILE_NAME_HEADER]: encodeURIComponent(fileName),
        [FILE_TYPE_HEADER]: file.type || "application/octet-stream",
      },
      body: file,
    });
  } catch {
    throw new ApiError(0, "The server can't be reached.");
  }
  const data = (await response.json().catch(() => null)) as {
    error?: string;
    attachment?: Attachment;
  } | null;
  if (!response.ok || !data?.attachment) {
    const message =
      response.status === 413
        ? "This file is too large."
        : (data?.error ?? "The file could not be uploaded.");
    throw new ApiError(response.status, message);
  }
  return data.attachment;
}

export function deleteAttachment(projectId: string, a: Attachment) {
  return api(attachmentUrl(a, projectId), { method: "DELETE" });
}
