import { memo, useState } from "react";
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from "@xyflow/react";
import { useWhiteboardActions } from "./context.js";
import type { BoardFlowEdge } from "./flow.js";
import { parseCubic, pointOnCubic } from "./edgeGeometry.js";

function LabeledEdgeComponent(props: EdgeProps<BoardFlowEdge>) {
  const { id, data, selected } = props;
  const { setConnectionLabel } = useWhiteboardActions();
  const [editing, setEditing] = useState(false);
  const [path, labelX, labelY] = getBezierPath(props);
  const label = data?.label ?? "";

  // The arrow sits in the middle of the line, pointing along it.
  const cubic = parseCubic(path);
  const mid = cubic ? pointOnCubic(cubic, 0.5) : { point: { x: labelX, y: labelY }, angle: 0 };
  // Labels sit just below the arrow so the two never overlap.
  const labelOffset = 22;

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        className={data?.viaCollapsedArea ? "edge--collapsed" : undefined}
      />
      <path
        className="edge-arrow"
        d="M -7 -7 L 7 0 L -7 7 Z"
        transform={`translate(${mid.point.x} ${mid.point.y}) rotate(${mid.angle})`}
      />
      <EdgeLabelRenderer>
        <div
          className="edge-label nodrag nopan"
          style={{
            transform: `translate(-50%, 0) translate(${mid.point.x}px, ${mid.point.y + labelOffset - 10}px)`,
          }}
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
