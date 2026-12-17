import { useEffect, useRef, useState } from "react";
import { INLINE_IMAGE_TYPES, type Attachment } from "@consilium/shared";
import { formatBytes } from "../format.js";
import {
  attachmentUrl,
  deleteAttachment,
  listAttachments,
  uploadAttachment,
} from "./attachments.js";

interface Props {
  projectId: string;
  taskId: string;
  canEdit: boolean;
}

/** Files of a task. Images get a preview; every file downloads, none is opened in the app. */
export function AttachmentList({ projectId, taskId, canEdit }: Props) {
  const [files, setFiles] = useState<Attachment[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    listAttachments(projectId, taskId).then(
      (list) => !cancelled && setFiles(list),
      () => !cancelled && setFiles([]),
    );
    return () => {
      cancelled = true;
    };
  }, [projectId, taskId]);

  const upload = async (picked: FileList | null) => {
    if (!picked || picked.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      for (const file of Array.from(picked)) {
        const added = await uploadAttachment(projectId, taskId, file, file.name);
        setFiles((list) => [...(list ?? []), added]);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const remove = async (file: Attachment) => {
    setError(null);
    try {
      await deleteAttachment(projectId, file);
      setFiles((list) => (list ?? []).filter((f) => f.id !== file.id));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="field attachments" aria-label="Files">
      <span>Files</span>
      {files === null ? (
        <p className="muted small">Loading…</p>
      ) : files.length === 0 ? (
        <p className="muted small">No files yet.</p>
      ) : (
        <ul className="attachment-list">
          {files.map((f) => {
            const url = attachmentUrl(f, projectId);
            return (
              <li key={f.id} className="attachment">
                {INLINE_IMAGE_TYPES.includes(f.mimeType) ? (
                  <img className="attachment-thumb" src={url} alt="" />
                ) : (
                  <span className="attachment-thumb attachment-thumb--file" aria-hidden="true">
                    {(f.fileName.split(".").at(-1) ?? "").slice(0, 4).toUpperCase() || "FILE"}
                  </span>
                )}
                <a className="attachment-name" href={url} download={f.fileName} title={f.fileName}>
                  {f.fileName}
                </a>
                <span className="muted small">{formatBytes(f.sizeBytes)}</span>
                {canEdit && (
                  <button
                    className="icon-button"
                    aria-label={`Remove ${f.fileName}`}
                    title="Remove file"
                    onClick={() => void remove(f)}
                  >
                    ×
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {canEdit && (
        <label className="button-soft attachment-add">
          {busy ? "Uploading…" : "Add file"}
          <input
            ref={input}
            type="file"
            multiple
            className="visually-hidden"
            disabled={busy}
            onChange={(e) => void upload(e.target.files)}
          />
        </label>
      )}
      {error && <p className="form-error">{error}</p>}
    </section>
  );
}
