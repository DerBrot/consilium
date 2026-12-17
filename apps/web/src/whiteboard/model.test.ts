import { describe, expect, it } from "vitest";
import {
  AREA_HEADER_HEIGHT,
  CARD_HEADER_HEIGHT,
  absolutePositionOf,
  addArea,
  addNote,
  align,
  arrangeArea,
  connect,
  createState,
  deleteItems,
  distribute,
  dropTargetFor,
  hiddenBy,
  moveItem,
  reparent,
  setCardCollapsed,
  updateArea,
  visibleSizeOf,
  type BoardState,
} from "./model.js";
import { toFlow } from "./flow.js";
import { record, redo, undo, emptyHistory } from "./history.js";
import { plainText, searchBoard } from "./search.js";

const empty = (): BoardState => createState(crypto.randomUUID(), [], [], []);

function twoNotesInArea() {
  const [s1, a] = addNote(empty(), { x: 100, y: 100 });
  const [s2, b] = addNote(s1, { x: 400, y: 100 });
  const [s3, area] = addArea(s2, { x: 0, y: 0 }, [a.id, b.id]);
  return { state: s3, a, b, area };
}

describe("areas", () => {
  it("wraps selected items and keeps them in place", () => {
    const { state, a, area } = twoNotesInArea();
    expect(state.nodes[a.id]?.areaId).toBe(area.id);
    expect(absolutePositionOf(state, a.id)).toEqual({ x: 100, y: 100 });
    expect(state.areas[area.id]!.position.y).toBeLessThan(100 - AREA_HEADER_HEIGHT);
  });

  it("moves its contents along with it", () => {
    const { state, a, area } = twoNotesInArea();
    const pos = state.areas[area.id]!.position;
    const moved = moveItem(state, area.id, { x: pos.x + 50, y: pos.y });
    expect(absolutePositionOf(moved, a.id)).toEqual({ x: 150, y: 100 });
  });

  it("hides contents when collapsed and routes connections to the area", () => {
    const { state, a, b, area } = twoNotesInArea();
    const [s1, outside] = addNote(state, { x: 900, y: 100 });
    const s2 = connect(connect(s1, a.id, outside.id), a.id, b.id);
    const collapsed = updateArea(s2, area.id, { collapsed: true });

    expect(hiddenBy(collapsed, a.id)).toBe(area.id);
    const flow = toFlow(collapsed, new Set());
    expect(flow.nodes.find((n) => n.id === a.id)?.hidden).toBe(true);
    // The internal a->b connection disappears; a->outside now starts at the area.
    expect(flow.edges).toHaveLength(1);
    expect(flow.edges[0]).toMatchObject({ source: area.id, target: outside.id });
    expect(flow.edges[0]?.data?.viaCollapsedArea).toBe(true);
  });

  it("finds the innermost expanded area under a dropped item", () => {
    const { state, area } = twoNotesInArea();
    const [s1, inner] = addArea(state, { x: 0, y: 0 });
    const s2 = reparent(s1, inner.id, area.id);
    const s3 = moveItem(s2, inner.id, { x: 10, y: AREA_HEADER_HEIGHT + 10 });
    const [s4, note] = addNote(s3, absolutePositionOf(s3, inner.id));
    const s5 = moveItem(s4, note.id, {
      x: absolutePositionOf(s4, inner.id).x + 20,
      y: absolutePositionOf(s4, inner.id).y + AREA_HEADER_HEIGHT + 20,
    });
    expect(dropTargetFor(s5, note.id)).toBe(inner.id);
    expect(dropTargetFor(updateArea(s5, inner.id, { collapsed: true }), note.id)).toBe(area.id);
  });

  it("never puts an area inside itself", () => {
    const { state, area } = twoNotesInArea();
    const [s1, inner] = addArea(state, { x: 0, y: 0 });
    const s2 = reparent(s1, inner.id, area.id);
    expect(reparent(s2, area.id, inner.id)).toBe(s2);
  });

  it("keeps contents when an area is deleted", () => {
    const { state, a, area } = twoNotesInArea();
    const next = deleteItems(state, [area.id]);
    expect(next.areas[area.id]).toBeUndefined();
    expect(next.nodes[a.id]).toMatchObject({ areaId: null, position: { x: 100, y: 100 } });
  });

  it("arranges contents and fits the area around them", () => {
    const { state, a, b, area } = twoNotesInArea();
    const next = arrangeArea(moveItem(state, b.id, { x: 600, y: 500 }), area.id);
    const pa = absolutePositionOf(next, a.id);
    const pb = absolutePositionOf(next, b.id);
    expect(pa.y).toBe(pb.y);
    const box = next.areas[area.id]!;
    expect(box.size.width).toBeLessThan(600);
  });
});

describe("connections", () => {
  it("ignores self-links and duplicates; deleting a note removes its links", () => {
    const [s1, a] = addNote(empty(), { x: 0, y: 0 });
    const [s2, b] = addNote(s1, { x: 300, y: 0 });
    const s3 = connect(connect(connect(s2, a.id, b.id), a.id, b.id), a.id, a.id);
    expect(Object.keys(s3.connections)).toHaveLength(1);
    expect(Object.keys(deleteItems(s3, [b.id]).connections)).toHaveLength(0);
  });
});

describe("layout", () => {
  it("aligns and distributes", () => {
    let s = empty();
    const ids: string[] = [];
    for (const [x, y] of [
      [0, 50],
      [100, 0],
      [700, 20],
    ] as const) {
      const [next, n] = addNote(s, { x, y });
      s = next;
      ids.push(n.id);
    }
    const top = align(s, ids, "top");
    expect(ids.map((id) => top.nodes[id]!.position.y)).toEqual([0, 0, 0]);
    const spread = distribute(s, ids, "x");
    const xs = ids.map((id) => spread.nodes[id]!.position.x);
    expect(xs[0]).toBe(0);
    expect(xs[2]).toBe(700);
    expect(xs[1]).toBe(350);
  });
});

describe("history", () => {
  it("undoes and redoes", () => {
    const s0 = empty();
    const [s1] = addNote(s0, { x: 0, y: 0 });
    const h = record(emptyHistory(), s0);
    const [h2, back] = undo(h, s1)!;
    expect(back).toBe(s0);
    const [, forward] = redo(h2, back)!;
    expect(forward).toBe(s1);
    expect(undo(emptyHistory(), s0)).toBeNull();
  });
});

describe("search", () => {
  it("finds text inside rich text notes", () => {
    const [s1, note] = addNote(empty(), { x: 0, y: 0 });
    const doc = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Ask Anna for the logo" }] }],
    };
    const s2 = {
      ...s1,
      nodes: { ...s1.nodes, [note.id]: { ...s1.nodes[note.id]!, content: doc } },
    };
    expect(plainText(doc)).toBe("Ask Anna for the logo");
    const results = searchBoard(s2 as BoardState, "anna");
    expect(results).toHaveLength(1);
    expect(results[0]?.snippet).toContain("Anna");
    expect(searchBoard(s2 as BoardState, "   ")).toEqual([]);
  });
});

describe("collapsible cards", () => {
  it("shows only the header of a collapsed note and keeps its size for later", () => {
    const [s1, note] = addNote(empty(), { x: 0, y: 0 });
    const collapsed = setCardCollapsed(s1, note.id, true);
    expect(visibleSizeOf(collapsed, note.id).height).toBe(CARD_HEADER_HEIGHT);
    expect(collapsed.nodes[note.id]!.size).toEqual(s1.nodes[note.id]!.size);
    const flowNode = toFlow(collapsed, new Set()).nodes.find((n) => n.id === note.id);
    expect(flowNode?.height).toBe(CARD_HEADER_HEIGHT);
  });

  it("passes area and connection details to the card", () => {
    const { state, a, b, area } = twoNotesInArea();
    const linked = connect(state, a.id, b.id);
    const titled = updateArea(linked, area.id, { title: "Ideas" });
    const node = toFlow(titled, new Set()).nodes.find((n) => n.id === a.id);
    expect(node?.data).toMatchObject({ info: { areaTitle: "Ideas", incoming: 0, outgoing: 1 } });
  });
});
