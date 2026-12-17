import { memo, useState } from "react";
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from "@xyflow/react";
import { useWhiteboardActions } from "./context.js";
import type { BoardFlowEdge } from "./flow.js";

function LabeledEdgeComponent(props: EdgeProps<BoardFlowEdge>) {
  const { id, data, selected, markerEnd } = props;
  const { setConnectionLabel } = useWhiteboardActions();
  const [editing, setEditing] = useState(false);
  const [path, labelX, labelY] = getBezierPath(props);
  const label = data?.label ?? "";

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        {...(markerEnd ? { markerEnd } : {})}
        className={data?.viaCollapsedArea ? "edge--collapsed" : undefined}
      />
      <EdgeLabelRenderer>
        <div
          className="edge-label nodrag nopan"
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
        >
          {editing ? (
            <input
              autoFocus
              aria-label="Connection label"
              defaultValue={label}
              onBlur={(e) => {
                setEditing(false);
                if (e.target.value !== label) setConnectionLabel(id, e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") setEditing(false);
              }}
            />
          ) : label ? (
            <span onDoubleClick={() => setEditing(true)} title="Double-click to edit">
              {label}
            </span>
          ) : selected && !data?.viaCollapsedArea ? (
            <button className="edge-add-label" onClick={() => setEditing(true)}>
              + Label
            </button>
          ) : null}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

export const LabeledEdge = memo(LabeledEdgeComponent);
