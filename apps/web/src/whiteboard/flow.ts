import { MarkerType, type Edge, type Node } from "@xyflow/react";
import type { Area, FileNode, NoteNode } from "@consilium/shared";
import {
  AREA_HEADER_HEIGHT,
  CARD_HEADER_HEIGHT,
  ancestorsOf,
  childrenOf,
  hiddenBy,
  type BoardState,
} from "./model.js";

/** Context shown in a card's info panel. */
export interface CardInfo {
  areaTitle: string | null;
  incoming: number;
  outgoing: number;
}

export type NoteFlowNode = Node<{ note: NoteNode; info: CardInfo }, "note">;
export type FileFlowNode = Node<{ file: FileNode; info: CardInfo }, "file">;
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

  const incoming = new Map<string, number>();
  const outgoing = new Map<string, number>();
  for (const c of Object.values(state.connections)) {
    outgoing.set(c.sourceId, (outgoing.get(c.sourceId) ?? 0) + 1);
    incoming.set(c.targetId, (incoming.get(c.targetId) ?? 0) + 1);
  }

  const boardNodes = Object.values(state.nodes).map((node): BoardFlowNode => {
    const info: CardInfo = {
      areaTitle: node.areaId ? (state.areas[node.areaId]?.title ?? "") : null,
      incoming: incoming.get(node.id) ?? 0,
      outgoing: outgoing.get(node.id) ?? 0,
    };
    const common = {
      id: node.id,
      position: node.position,
      width: node.size.width,
      height: node.collapsed ? CARD_HEADER_HEIGHT : node.size.height,
      hidden: hiddenBy(state, node.id) !== null,
      selected: selected.has(node.id),
      ...(node.areaId ? { parentId: node.areaId } : {}),
    };
    return node.kind === "note"
      ? { ...common, type: "note", data: { note: node, info }, dragHandle: ".card-header" }
      : { ...common, type: "file", data: { file: node, info }, dragHandle: ".card-header" };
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
