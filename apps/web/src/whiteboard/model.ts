import type {
  Area,
  BoardNode,
  Connection,
  FileNode,
  NoteNode,
  Point,
  Size,
} from "@consilium/shared";

/**
 * The whiteboard's domain state. Updates are immutable: a changed record is a new object,
 * which lets persistence and undo work by comparing references.
 */
export interface BoardState {
  boardId: string;
  nodes: Record<string, BoardNode>;
  areas: Record<string, Area>;
  connections: Record<string, Connection>;
}

export type ItemId = string;

export const AREA_HEADER_HEIGHT = 44;
export const CARD_HEADER_HEIGHT = 44;
export const DEFAULT_NOTE_SIZE: Size = { width: 240, height: 180 };
export const DEFAULT_AREA_SIZE: Size = { width: 480, height: 320 };
export const AREA_PADDING = 24;

const now = () => new Date().toISOString();
const byId = <T extends { id: string }>(items: T[]) =>
  Object.fromEntries(items.map((i) => [i.id, i])) as Record<string, T>;

export function createState(
  boardId: string,
  nodes: BoardNode[],
  areas: Area[],
  connections: Connection[],
): BoardState {
  return { boardId, nodes: byId(nodes), areas: byId(areas), connections: byId(connections) };
}

export const isArea = (state: BoardState, id: ItemId) => id in state.areas;

/** The area an item sits in, or null for the board itself. */
export function parentOf(state: BoardState, id: ItemId): string | null {
  const node = state.nodes[id];
  if (node) return node.areaId;
  return state.areas[id]?.parentAreaId ?? null;
}

export function positionOf(state: BoardState, id: ItemId): Point {
  const item = state.nodes[id] ?? state.areas[id];
  if (!item) throw new Error(`Unknown item ${id}`);
  return item.position;
}

/** Size as it appears on the board, i.e. only the header for a collapsed area. */
export function visibleSizeOf(state: BoardState, id: ItemId): Size {
  const area = state.areas[id];
  if (area)
    return area.collapsed ? { width: area.size.width, height: AREA_HEADER_HEIGHT } : area.size;
  const node = state.nodes[id];
  if (!node) throw new Error(`Unknown item ${id}`);
  return node.collapsed ? { width: node.size.width, height: CARD_HEADER_HEIGHT } : node.size;
}

export function absolutePositionOf(state: BoardState, id: ItemId): Point {
  let { x, y } = positionOf(state, id);
  let parent = parentOf(state, id);
  while (parent) {
    const p = state.areas[parent];
    if (!p) break;
    x += p.position.x;
    y += p.position.y;
    parent = p.parentAreaId;
  }
  return { x, y };
}

/** All areas that contain the item, innermost first. */
export function ancestorsOf(state: BoardState, id: ItemId): string[] {
  const result: string[] = [];
  let parent = parentOf(state, id);
  while (parent && state.areas[parent]) {
    result.push(parent);
    parent = state.areas[parent]!.parentAreaId;
  }
  return result;
}

export function childrenOf(state: BoardState, areaId: string | null): ItemId[] {
  return [
    ...Object.values(state.areas)
      .filter((a) => a.parentAreaId === areaId)
      .map((a) => a.id),
    ...Object.values(state.nodes)
      .filter((n) => n.areaId === areaId)
      .map((n) => n.id),
  ];
}

export function descendantsOf(state: BoardState, areaId: string): ItemId[] {
  const result: ItemId[] = [];
  const stack = [areaId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const child of childrenOf(state, current)) {
      result.push(child);
      if (isArea(state, child)) stack.push(child);
    }
  }
  return result;
}

/** The outermost collapsed area that hides this item, or null if it is visible. */
export function hiddenBy(state: BoardState, id: ItemId): string | null {
  const collapsed = ancestorsOf(state, id).filter((a) => state.areas[a]!.collapsed);
  return collapsed.at(-1) ?? null;
}

function setItem(
  state: BoardState,
  id: ItemId,
  patch: Partial<BoardNode> & Partial<Area>,
): BoardState {
  const stamp = { updatedAt: now() };
  if (state.nodes[id]) {
    return {
      ...state,
      nodes: { ...state.nodes, [id]: { ...state.nodes[id], ...patch, ...stamp } as BoardNode },
    };
  }
  if (state.areas[id]) {
    return { ...state, areas: { ...state.areas, [id]: { ...state.areas[id]!, ...patch } } };
  }
  return state;
}

export function moveItem(state: BoardState, id: ItemId, position: Point): BoardState {
  return setItem(state, id, { position });
}

export function resizeItem(state: BoardState, id: ItemId, size: Size): BoardState {
  return setItem(state, id, { size });
}

export function updateNote(
  state: BoardState,
  id: string,
  patch: Partial<Pick<NoteNode, "title" | "content" | "color">>,
): BoardState {
  return setItem(state, id, patch);
}

export function setCardCollapsed(state: BoardState, id: string, collapsed: boolean): BoardState {
  if (!state.nodes[id]) return state;
  return setItem(state, id, { collapsed });
}

export function updateArea(
  state: BoardState,
  id: string,
  patch: Partial<Pick<Area, "title" | "color" | "collapsed">>,
): BoardState {
  return setItem(state, id, patch);
}

/** Moves an item into another area (or onto the board) while keeping it in place on screen. */
export function reparent(state: BoardState, id: ItemId, newParent: string | null): BoardState {
  if (parentOf(state, id) === newParent) return state;
  if (newParent && (newParent === id || descendantsOf(state, id).includes(newParent))) return state;

  const abs = absolutePositionOf(state, id);
  const origin = newParent ? absolutePositionOf(state, newParent) : { x: 0, y: 0 };
  const position = { x: abs.x - origin.x, y: abs.y - origin.y };
  if (state.nodes[id]) return setItem(state, id, { areaId: newParent, position });
  return setItem(state, id, { parentAreaId: newParent, position });
}

/**
 * The innermost expanded area whose body contains the item's centre, ignoring the item
 * itself and anything inside it.
 */
export function dropTargetFor(state: BoardState, id: ItemId): string | null {
  const pos = absolutePositionOf(state, id);
  const size = visibleSizeOf(state, id);
  const center = { x: pos.x + size.width / 2, y: pos.y + size.height / 2 };
  const excluded = new Set([id, ...(isArea(state, id) ? descendantsOf(state, id) : [])]);

  let best: { id: string; area: number } | null = null;
  for (const area of Object.values(state.areas)) {
    if (excluded.has(area.id) || area.collapsed || hiddenBy(state, area.id)) continue;
    const a = absolutePositionOf(state, area.id);
    const inside =
      center.x >= a.x &&
      center.x <= a.x + area.size.width &&
      center.y >= a.y + AREA_HEADER_HEIGHT &&
      center.y <= a.y + area.size.height;
    const surface = area.size.width * area.size.height;
    if (inside && (!best || surface < best.area)) best = { id: area.id, area: surface };
  }
  return best?.id ?? null;
}

export function addNote(
  state: BoardState,
  position: Point,
  areaId: string | null = null,
): [BoardState, NoteNode] {
  const note: NoteNode = {
    kind: "note",
    id: crypto.randomUUID(),
    boardId: state.boardId,
    areaId,
    position,
    size: { ...DEFAULT_NOTE_SIZE },
    collapsed: false,
    title: "",
    content: null,
    color: null,
    createdAt: now(),
    updatedAt: now(),
  };
  return [{ ...state, nodes: { ...state.nodes, [note.id]: note } }, note];
}

export function addFile(
  state: BoardState,
  position: Point,
  file: Pick<FileNode, "fileName" | "mimeType" | "sizeBytes" | "blobKey">,
  size: Size,
): [BoardState, FileNode] {
  const node: FileNode = {
    kind: "file",
    id: crypto.randomUUID(),
    boardId: state.boardId,
    areaId: null,
    position,
    size,
    collapsed: false,
    ...file,
    createdAt: now(),
    updatedAt: now(),
  };
  return [{ ...state, nodes: { ...state.nodes, [node.id]: node } }, node];
}

/**
 * Adds an area. When items are given, the area is placed around them and they move into it.
 */
export function addArea(
  state: BoardState,
  position: Point,
  wrap: ItemId[] = [],
): [BoardState, Area] {
  const topLevel = wrap.filter((id) => !ancestorsOf(state, id).some((a) => wrap.includes(a)));
  const parents = new Set(topLevel.map((id) => parentOf(state, id)));
  const parentAreaId = parents.size === 1 ? [...parents][0]! : null;

  let absPosition = position;
  let size = { ...DEFAULT_AREA_SIZE };
  if (topLevel.length > 0) {
    const box = boundsOf(state, topLevel);
    absPosition = { x: box.x - AREA_PADDING, y: box.y - AREA_PADDING - AREA_HEADER_HEIGHT };
    size = {
      width: box.width + AREA_PADDING * 2,
      height: box.height + AREA_PADDING * 2 + AREA_HEADER_HEIGHT,
    };
  }
  const origin = parentAreaId ? absolutePositionOf(state, parentAreaId) : { x: 0, y: 0 };
  const area: Area = {
    id: crypto.randomUUID(),
    boardId: state.boardId,
    parentAreaId,
    title: "",
    color: null,
    position: { x: absPosition.x - origin.x, y: absPosition.y - origin.y },
    size,
    collapsed: false,
  };
  let next: BoardState = { ...state, areas: { ...state.areas, [area.id]: area } };
  for (const id of topLevel) next = reparent(next, id, area.id);
  return [next, area];
}

export function connect(state: BoardState, sourceId: ItemId, targetId: ItemId): BoardState {
  if (sourceId === targetId) return state;
  const exists = Object.values(state.connections).some(
    (c) => c.sourceId === sourceId && c.targetId === targetId,
  );
  if (exists) return state;
  const connection: Connection = {
    id: crypto.randomUUID(),
    boardId: state.boardId,
    sourceId,
    targetId,
    label: "",
  };
  return { ...state, connections: { ...state.connections, [connection.id]: connection } };
}

export function setConnectionLabel(state: BoardState, id: string, label: string): BoardState {
  const c = state.connections[id];
  if (!c) return state;
  return { ...state, connections: { ...state.connections, [id]: { ...c, label } } };
}

/**
 * Deletes items and connections. Deleting an area keeps its contents: they move to the
 * area's parent, in place.
 */
export function deleteItems(
  state: BoardState,
  itemIds: ItemId[],
  connectionIds: string[] = [],
): BoardState {
  let next = state;
  const doomed = new Set(itemIds);

  for (const id of itemIds) {
    const area = next.areas[id];
    if (!area) continue;
    for (const child of childrenOf(next, id)) {
      if (!doomed.has(child)) next = reparent(next, child, area.parentAreaId);
    }
  }

  const nodes = { ...next.nodes };
  const areas = { ...next.areas };
  for (const id of doomed) {
    delete nodes[id];
    delete areas[id];
  }
  const dropConnections = new Set(connectionIds);
  const connections = Object.fromEntries(
    Object.entries(next.connections).filter(
      ([id, c]) => !dropConnections.has(id) && !doomed.has(c.sourceId) && !doomed.has(c.targetId),
    ),
  );
  return { ...next, nodes, areas, connections };
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function boundsOf(state: BoardState, ids: ItemId[]): Rect {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const id of ids) {
    const p = absolutePositionOf(state, id);
    const s = visibleSizeOf(state, id);
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x + s.width);
    maxY = Math.max(maxY, p.y + s.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** Sets an item's absolute position, converting to its parent's coordinates. */
function moveAbsolute(state: BoardState, id: ItemId, abs: Point): BoardState {
  const parent = parentOf(state, id);
  const origin = parent ? absolutePositionOf(state, parent) : { x: 0, y: 0 };
  return moveItem(state, id, { x: abs.x - origin.x, y: abs.y - origin.y });
}

export type Alignment = "left" | "top" | "centerX" | "centerY";

export function align(state: BoardState, ids: ItemId[], how: Alignment): BoardState {
  if (ids.length < 2) return state;
  const box = boundsOf(state, ids);
  let next = state;
  for (const id of ids) {
    const p = absolutePositionOf(next, id);
    const s = visibleSizeOf(next, id);
    const target =
      how === "left"
        ? { x: box.x, y: p.y }
        : how === "top"
          ? { x: p.x, y: box.y }
          : how === "centerX"
            ? { x: box.x + box.width / 2 - s.width / 2, y: p.y }
            : { x: p.x, y: box.y + box.height / 2 - s.height / 2 };
    next = moveAbsolute(next, id, target);
  }
  return next;
}

/** Spaces items evenly between the first and last one along an axis. */
export function distribute(state: BoardState, ids: ItemId[], axis: "x" | "y"): BoardState {
  if (ids.length < 3) return state;
  const dim = axis === "x" ? "width" : "height";
  const sorted = [...ids].sort(
    (a, b) => absolutePositionOf(state, a)[axis] - absolutePositionOf(state, b)[axis],
  );
  const box = boundsOf(state, ids);
  const total = sorted.reduce((sum, id) => sum + visibleSizeOf(state, id)[dim], 0);
  const gap = ((axis === "x" ? box.width : box.height) - total) / (sorted.length - 1);
  let cursor = axis === "x" ? box.x : box.y;
  let next = state;
  for (const id of sorted) {
    const p = absolutePositionOf(next, id);
    next = moveAbsolute(next, id, axis === "x" ? { x: cursor, y: p.y } : { x: p.x, y: cursor });
    cursor += visibleSizeOf(state, id)[dim] + gap;
  }
  return next;
}

/** Arranges items in a tidy grid, in reading order, starting at their top-left corner. */
export function arrangeInGrid(state: BoardState, ids: ItemId[], gap = 24): BoardState {
  if (ids.length === 0) return state;
  const box = boundsOf(state, ids);
  const sorted = [...ids].sort((a, b) => {
    const pa = absolutePositionOf(state, a);
    const pb = absolutePositionOf(state, b);
    return Math.abs(pa.y - pb.y) > 40 ? pa.y - pb.y : pa.x - pb.x;
  });
  const columns = Math.ceil(Math.sqrt(sorted.length));
  const colWidth = Math.max(...sorted.map((id) => visibleSizeOf(state, id).width));
  let next = state;
  let y = box.y;
  for (let row = 0; row * columns < sorted.length; row++) {
    const rowIds = sorted.slice(row * columns, row * columns + columns);
    rowIds.forEach((id, col) => {
      next = moveAbsolute(next, id, { x: box.x + col * (colWidth + gap), y });
    });
    y += Math.max(...rowIds.map((id) => visibleSizeOf(state, id).height)) + gap;
  }
  return next;
}

/** Arranges an area's contents in a grid and fits the area around them. */
export function arrangeArea(state: BoardState, areaId: string): BoardState {
  const children = childrenOf(state, areaId);
  if (!state.areas[areaId] || children.length === 0) return state;
  const origin = absolutePositionOf(state, areaId);

  let next = arrangeInGrid(state, children);
  const box = boundsOf(next, children);
  const dx = origin.x + AREA_PADDING - box.x;
  const dy = origin.y + AREA_HEADER_HEIGHT + AREA_PADDING - box.y;
  for (const id of children) {
    const p = absolutePositionOf(next, id);
    next = moveAbsolute(next, id, { x: p.x + dx, y: p.y + dy });
  }
  return resizeItem(next, areaId, {
    width: box.width + AREA_PADDING * 2,
    height: box.height + AREA_PADDING * 2 + AREA_HEADER_HEIGHT,
  });
}
