import { MarkerType, type Edge, type Node } from "@xyflow/react";
import type { Area, FileNode, NoteNode } from "@consilium/shared";
import { AREA_HEADER_HEIGHT, ancestorsOf, childrenOf, hiddenBy, type BoardState } from "./model.js";

export type NoteFlowNode = Node<{ note: NoteNode }, "note">;
export type FileFlowNode = Node<{ file: FileNode }, "file">;
export type AreaFlowNode = Node<{ area: Area; itemCount: number }, "area">;
export type BoardFlowNode = NoteFlowNode | FileFlowNode | AreaFlowNode;
export type BoardFlowEdge = Edge<{ label: string; viaCollapsedArea: boolean }, "labeled">;

const AREA_Z = -1000;

/** Builds React Flow nodes and edges from the board state. */
export function toFlow(
  state: BoardState,
  selected: ReadonlySet<string>,
): { nodes: BoardFlowNode[]; edges: BoardFlowEdge[] } {
  const areas = Object.values(state.areas)
    .map((area) => ({ area, depth: ancestorsOf(state, area.id).length }))
    // React Flow needs parents before their children.
    .sort((a, b) => a.depth - b.depth);

  const areaNodes: AreaFlowNode[] = areas.map(({ area, depth }) => ({
    id: area.id,
    type: "area",
    position: area.position,
    width: area.size.width,
    height: area.collapsed ? AREA_HEADER_HEIGHT : area.size.height,
    data: { area, itemCount: countItems(state, area.id) },
    dragHandle: ".area-header",
    zIndex: AREA_Z + depth,
    hidden: hiddenBy(state, area.id) !== null,
    selected: selected.has(area.id),
    ...(area.parentAreaId ? { parentId: area.parentAreaId } : {}),
  }));

  const boardNodes = Object.values(state.nodes).map((node): BoardFlowNode => {
    const common = {
      id: node.id,
      position: node.position,
      width: node.size.width,
      height: node.size.height,
      hidden: hiddenBy(state, node.id) !== null,
      selected: selected.has(node.id),
      ...(node.areaId ? { parentId: node.areaId } : {}),
    };
    return node.kind === "note"
      ? { ...common, type: "note", data: { note: node }, dragHandle: ".note-header" }
      : { ...common, type: "file", data: { file: node }, dragHandle: ".file-header" };
  });

  const edges: BoardFlowEdge[] = [];
  const seen = new Set<string>();
  for (const c of Object.values(state.connections)) {
    const sourceHidden = hiddenBy(state, c.sourceId);
    const targetHidden = hiddenBy(state, c.targetId);
    const source = sourceHidden ?? c.sourceId;
    const target = targetHidden ?? c.targetId;
    if (source === target) continue;
    const key = `${source}->${target}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({
      id: c.id,
      type: "labeled",
      source,
      target,
      selected: selected.has(c.id),
      markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 },
      data: { label: c.label, viaCollapsedArea: source !== c.sourceId || target !== c.targetId },
    });
  }

  return { nodes: [...areaNodes, ...boardNodes], edges };
}

function countItems(state: BoardState, areaId: string): number {
  return childrenOf(state, areaId).reduce(
    (sum, id) => sum + (state.areas[id] ? 1 + countItems(state, id) : 1),
    0,
  );
}
