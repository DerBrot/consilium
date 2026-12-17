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
          {collapsed ? "▸" : "▾"}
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
        <span className="area-count">
          {itemCount} {itemCount === 1 ? "item" : "items"}
        </span>
        {!collapsed && itemCount > 0 && (
          <button
            className="area-action nodrag"
            title="Arrange items"
            aria-label="Arrange items"
            onClick={() => arrangeArea(id)}
          >
            ⊞
          </button>
        )}
        <ColorPicker value={color} onChange={(c) => updateArea(id, { color: c })} />
        <button
          className="card-delete nodrag"
          aria-label="Delete area"
          title="Delete area (keeps its contents)"
          onClick={() => deleteItems([id])}
        >
          ×
        </button>
      </header>
      {!collapsed && <div className="area-body" />}
    </div>
  );
}

export const AreaNode = memo(AreaNodeComponent);
