import { memo, useEffect, useState } from "react";
import { NodeResizer, type NodeProps } from "@xyflow/react";
import { useWhiteboardActions } from "./context.js";
import { Pins } from "./Pins.js";
import type { FileFlowNode } from "./flow.js";

/** Only these are shown inline. Everything else can only be downloaded, never opened here. */
export const INLINE_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
]);

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function useObjectUrl(blobKey: string, enabled: boolean): string | null {
  const { loadFile } = useWhiteboardActions();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let created: string | null = null;
    let cancelled = false;
    void loadFile(blobKey).then((blob) => {
      if (cancelled || !blob) return;
      created = URL.createObjectURL(blob);
      setUrl(created);
    });
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [blobKey, enabled, loadFile]);
  return url;
}

function FileCardComponent({ id, data, selected }: NodeProps<FileFlowNode>) {
  const { deleteItems, loadFile } = useWhiteboardActions();
  const { file } = data;
  const isImage = INLINE_IMAGE_TYPES.has(file.mimeType);
  const imageUrl = useObjectUrl(file.blobKey, isImage);

  const download = async () => {
    const blob = await loadFile(file.blobKey);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  return (
    <div className={`file-card${selected ? " is-selected" : ""}`} data-testid="file-card">
      <NodeResizer isVisible={selected} minWidth={140} minHeight={90} keepAspectRatio={isImage} />
      <Pins />
      <header className="file-header">
        <span className="note-grip" aria-hidden="true">
          ⠿
        </span>
        <span className="file-name" title={file.fileName}>
          {file.fileName}
        </span>
        <button
          className="card-delete nodrag"
          aria-label="Delete file"
          title="Delete file"
          onClick={() => deleteItems([id])}
        >
          ×
        </button>
      </header>
      {isImage ? (
        <div className="file-image">
          {imageUrl && <img src={imageUrl} alt={file.fileName} draggable={false} />}
        </div>
      ) : (
        <div className="file-body">
          <span className="file-icon" aria-hidden="true">
            {file.mimeType === "application/pdf" ? "PDF" : "FILE"}
          </span>
          <span className="file-meta">{formatBytes(file.sizeBytes)}</span>
          <button className="file-download nodrag" onClick={() => void download()}>
            Download
          </button>
        </div>
      )}
    </div>
  );
}

export const FileCard = memo(FileCardComponent);
