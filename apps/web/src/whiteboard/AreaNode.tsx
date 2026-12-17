import { memo } from "react";
import { NodeResizer, type NodeProps } from "@xyflow/react";
import { useWhiteboardActions } from "./context.js";
import { ColorPicker } from "./ColorPicker.js";
import { DEFAULT_AREA_COLOR } from "./colors.js";
import { Pins } from "./Pins.js";
import type { AreaFlowNode } from "./flow.js";

function AreaNodeComponent({ id, data, selected }: NodeProps<AreaFlowNode>) {
  const { updateArea, arrangeArea, deleteItems } = useWhiteboardActions();
  const { area, itemCount } = data;
  const color = area.color ?? DEFAULT_AREA_COLOR;
  const collapsed = area.collapsed;

  return (
    <div
      className={`area${collapsed ? " is-collapsed" : ""}${selected ? " is-selected" : ""}`}
      style={{ ["--area-color" as string]: color }}
      data-testid="area"
    >
      <NodeResizer isVisible={selected && !collapsed} minWidth={200} minHeight={120} />
      <Pins />
      <header className="area-header">
        <button
          className="area-toggle nodrag"
          aria-label={collapsed ? "Expand area" : "Collapse area"}
          title={collapsed ? "Expand area" : "Collapse area"}
          aria-expanded={!collapsed}
          onClick={() => updateArea(id, { collapsed: !collapsed })}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d={collapsed ? "M6 4l4 4-4 4" : "M4 6l4 4 4-4"} />
          </svg>
        </button>
        <input
          key={area.title}
          className="area-title nodrag"
          placeholder="Untitled area"
          aria-label="Area title"
          defaultValue={area.title}
          onBlur={(e) => {
            if (e.target.value !== area.title) updateArea(id, { title: e.target.value });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
        <span className="area-count" title={`${itemCount} ${itemCount === 1 ? "item" : "items"}`}>
          {itemCount}
        </span>
        {!collapsed && itemCount > 0 && (
          <button
            className="area-action nodrag"
            title="Arrange items"
            aria-label="Arrange items"
            onClick={() => arrangeArea(id)}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" />
              <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" />
              <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" />
              <rect x="9" y="9" width="4.5" height="4.5" rx="1" />
            </svg>
          </button>
        )}
        <ColorPicker value={color} onChange={(c) => updateArea(id, { color: c })} />
        <button
          className="card-delete nodrag"
          aria-label="Delete area"
          title="Delete area (keeps its contents)"
          onClick={() => deleteItems([id])}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
          </svg>
        </button>
      </header>
      {!collapsed && <div className="area-body" />}
    </div>
  );
}

export const AreaNode = memo(AreaNodeComponent);
