import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { WhiteboardDb, WhiteboardStore } from "./db.js";

let db: WhiteboardDb;
let store: WhiteboardStore;

beforeEach(() => {
  db = new WhiteboardDb(`test-${crypto.randomUUID()}`);
  store = new WhiteboardStore(db);
});

afterEach(async () => {
  await db.delete();
});

describe("WhiteboardStore", () => {
  it("creates exactly one default board", async () => {
    const a = await store.getOrCreateDefaultBoard();
    const b = await store.getOrCreateDefaultBoard();
    expect(b.id).toBe(a.id);
    expect(await db.boards.count()).toBe(1);
  });

  it("creates, updates and deletes notes", async () => {
    const board = await store.getOrCreateDefaultBoard();
    const note = await store.createNote(board.id, { x: 10, y: 20 });

    await store.updateNote(note.id, { title: "Ideas", position: { x: 50, y: 60 } });
    let contents = await store.loadBoard(board.id);
    expect(contents.nodes).toHaveLength(1);
    expect(contents.nodes[0]).toMatchObject({ title: "Ideas", position: { x: 50, y: 60 } });

    await store.deleteNodes([note.id]);
    contents = await store.loadBoard(board.id);
    expect(contents.nodes).toHaveLength(0);
  });

  it("round-trips a board through export and import", async () => {
    const board = await store.getOrCreateDefaultBoard();
    const note = await store.createNote(board.id, { x: 0, y: 0 });
    await store.updateNote(note.id, {
      title: "Keep me",
      content: { type: "doc", content: [{ type: "paragraph" }] },
    });
    const exported = JSON.parse(JSON.stringify(await store.exportBoard(board.id)));

    await store.deleteNodes([note.id]);
    await store.createNote(board.id, { x: 5, y: 5 });

    const imported = await store.importBoard(board.id, exported);
    expect(imported.nodes).toHaveLength(1);
    expect(imported.nodes[0]).toMatchObject({ id: note.id, title: "Keep me" });
  });

  it("rejects an invalid import without changing the board", async () => {
    const board = await store.getOrCreateDefaultBoard();
    await store.createNote(board.id, { x: 0, y: 0 });

    await expect(store.importBoard(board.id, { format: "something-else" })).rejects.toThrow();
    expect((await store.loadBoard(board.id)).nodes).toHaveLength(1);
  });
});
