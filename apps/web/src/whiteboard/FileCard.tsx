import { memo, useEffect, useState } from "react";
import { NodeResizer, type NodeProps } from "@xyflow/react";
import { useWhiteboardActions } from "./context.js";
import { TaskIcon } from "./icons.js";
import { draftFromFile } from "../bridge/draft.js";
import { Pins } from "./Pins.js";
import type { FileFlowNode } from "./flow.js";
import { formatBytes } from "../format.js";
import { InfoPanel, WindowDots, formatDate, useInfoToggle } from "./CardChrome.js";

/** Only these are shown inline. Everything else can only be downloaded, never opened here. */
export const INLINE_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
]);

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

function fileLabel(mimeType: string): string {
  if (mimeType === "application/pdf") return "PDF";
  const sub = mimeType.split("/")[1] ?? "";
  return (sub.split(/[.+-]/).at(-1) ?? "file").slice(0, 4).toUpperCase() || "FILE";
}

function FileCardComponent({ id, data, selected }: NodeProps<FileFlowNode>) {
  const { deleteItems, loadFile, setCardCollapsed, saveAsTask } = useWhiteboardActions();
  const { file, info } = data;
  const { infoOpen, toggleInfo, closeInfo } = useInfoToggle();
  const collapsed = !!file.collapsed;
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
    <div
      className={`card file-card${selected ? " is-selected" : ""}${collapsed ? " is-collapsed" : ""}`}
      data-testid="file-card"
    >
      <NodeResizer
        isVisible={selected && !collapsed}
        minWidth={160}
        minHeight={100}
        keepAspectRatio={isImage}
      />
      <Pins />
      <header className="card-header">
        <WindowDots
          kind="file"
          collapsed={collapsed}
          infoOpen={infoOpen}
          onClose={() => deleteItems([id])}
          onToggleCollapse={() => setCardCollapsed(id, !collapsed)}
          onToggleInfo={toggleInfo}
        />
        <span className="card-title file-name" title={file.fileName}>
          {file.fileName}
        </span>
        <button
          className="card-action nodrag"
          aria-label="Save file as task"
          title="Save file as task"
          onClick={() => saveAsTask(draftFromFile(file))}
        >
          <TaskIcon />
        </button>
      </header>
      {!collapsed &&
        (isImage ? (
          <div className="file-image">
            {imageUrl && <img src={imageUrl} alt={file.fileName} draggable={false} />}
          </div>
        ) : (
          <div className="file-body">
            <span className="file-icon" aria-hidden="true">
              {fileLabel(file.mimeType)}
            </span>
            <span className="file-meta">{formatBytes(file.sizeBytes)}</span>
            <button className="button-soft nodrag" onClick={() => void download()}>
              Download
            </button>
          </div>
        ))}
      {infoOpen && (
        <InfoPanel
          info={info}
          onClose={closeInfo}
          rows={[
            ["Added", formatDate(file.createdAt)],
            ["Type", file.mimeType],
            ["Size", formatBytes(file.sizeBytes)],
          ]}
        />
      )}
    </div>
  );
}

export const FileCard = memo(FileCardComponent);
