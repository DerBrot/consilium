// @vitest-environment node
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Dexie from "dexie";
import {
  closeWhiteboardStores,
  getWhiteboardStore,
  LEGACY_DB_NAME,
  WhiteboardDb,
  WhiteboardStore,
} from "./db.js";
import { addArea, addFile, addNote, connect, deleteItems, updateNote } from "./model.js";

let db: WhiteboardDb;
let store: WhiteboardStore;

beforeEach(() => {
  db = new WhiteboardDb(`test-${crypto.randomUUID()}`);
  store = new WhiteboardStore(db);
});

afterEach(async () => {
  await db.delete();
});

async function emptyState() {
  const board = await store.getOrCreateDefaultBoard();
  return store.loadState(board.id);
}

describe("WhiteboardStore", () => {
  it("creates exactly one default board", async () => {
    const a = await store.getOrCreateDefaultBoard();
    const b = await store.getOrCreateDefaultBoard();
    expect(b.id).toBe(a.id);
    expect(await db.boards.count()).toBe(1);
  });

  it("saves only what changed and deletes what was removed", async () => {
    const s0 = await emptyState();
    const [s1, note] = addNote(s0, { x: 10, y: 20 });
    const [s2] = addNote(s1, { x: 300, y: 20 });
    const [s3, area] = addArea(s2, { x: 0, y: 0 }, [note.id]);
    const s4 = connect(
      s3,
      note.id,
      Object.keys(s3.nodes).find((id) => id !== note.id)!,
    );
    await store.saveDiff(s0, s4);

    let loaded = await store.loadState(s0.boardId);
    expect(Object.keys(loaded.nodes)).toHaveLength(2);
    expect(loaded.nodes[note.id]?.areaId).toBe(area.id);
    expect(Object.keys(loaded.connections)).toHaveLength(1);

    const s5 = deleteItems(updateNote(s4, note.id, { title: "Changed" }), [area.id]);
    await store.saveDiff(s4, s5);
    loaded = await store.loadState(s0.boardId);
    expect(loaded.areas).toEqual({});
    expect(loaded.nodes[note.id]).toMatchObject({ title: "Changed", areaId: null });
  });

  it("round-trips a board with files through export and import", async () => {
    const s0 = await emptyState();
    const blobKey = await store.putFile(
      new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }),
    );
    const [s1] = addFile(
      s0,
      { x: 0, y: 0 },
      { fileName: "a.png", mimeType: "image/png", sizeBytes: 3, blobKey },
      { width: 100, height: 100 },
    );
    const [s2, note] = addNote(s1, { x: 0, y: 0 });
    await store.saveDiff(s0, updateNote(s2, note.id, { title: "Keep me" }));
    const exported = JSON.parse(JSON.stringify(await store.exportBoard(s0.boardId)));
    expect(exported.version).toBe(2);
    expect(exported.files).toHaveLength(1);

    await db.files.clear();
    const imported = await store.importBoard(s0.boardId, exported);
    expect(imported.nodes[note.id]).toMatchObject({ title: "Keep me" });
    const blob = await store.getFile(blobKey);
    expect(blob).toBeDefined();
  });

  it("imports version 1 backups without files", async () => {
    const s0 = await emptyState();
    const [s1, note] = addNote(s0, { x: 0, y: 0 });
    await store.saveDiff(s0, s1);
    const v1 = { ...(await store.exportBoard(s0.boardId)), version: 1 } as Record<string, unknown>;
    delete v1.files;
    const imported = await store.importBoard(s0.boardId, JSON.parse(JSON.stringify(v1)));
    expect(imported.nodes[note.id]).toBeDefined();
  });

  it("rejects an invalid import without changing the board", async () => {
    const s0 = await emptyState();
    const [s1] = addNote(s0, { x: 0, y: 0 });
    await store.saveDiff(s0, s1);

    await expect(store.importBoard(s0.boardId, { format: "something-else" })).rejects.toThrow();
    expect(Object.keys((await store.loadState(s0.boardId)).nodes)).toHaveLength(1);
  });

  it("removes stored files no node uses any more", async () => {
    const s0 = await emptyState();
    const used = await store.putFile(new Blob(["a"]));
    await store.putFile(new Blob(["b"]));
    const [s1] = addFile(
      s0,
      { x: 0, y: 0 },
      { fileName: "a.txt", mimeType: "text/plain", sizeBytes: 1, blobKey: used },
      { width: 100, height: 100 },
    );
    await store.saveDiff(s0, s1);
    expect(await store.removeOrphanedFiles()).toBe(1);
    expect(await store.getFile(used)).toBeDefined();
  });
});

describe("whiteboards per account", () => {
  afterEach(async () => {
    closeWhiteboardStores();
    for (const name of await Dexie.getDatabaseNames()) await Dexie.delete(name);
  });

  it("keeps each account's board separate", async () => {
    const ada = getWhiteboardStore("ada");
    const bob = getWhiteboardStore("bob");
    const adaBoard = await ada.getOrCreateDefaultBoard();
    const before = await ada.loadState(adaBoard.id);
    await ada.saveDiff(before, addNote(before, { x: 0, y: 0 })[0]);

    const bobBoard = await bob.getOrCreateDefaultBoard();
    expect(bobBoard.id).not.toBe(adaBoard.id);
    expect(Object.keys((await bob.loadState(bobBoard.id)).nodes)).toHaveLength(0);
    expect(Object.keys((await ada.loadState(adaBoard.id)).nodes)).toHaveLength(1);
  });

  it("moves a board from before accounts to the first account that opens its whiteboard", async () => {
    const legacyDb = new WhiteboardDb(LEGACY_DB_NAME);
    const legacy = new WhiteboardStore(legacyDb);
    const old = await legacy.getOrCreateDefaultBoard();
    const before = await legacy.loadState(old.id);
    await legacy.saveDiff(before, addNote(before, { x: 0, y: 0 })[0]);
    const fileKey = await legacy.putFile(new Blob(["hi"], { type: "text/plain" }));
    legacyDb.close();

    const ada = getWhiteboardStore("ada");
    const board = await ada.getOrCreateDefaultBoard();
    expect(board.id).toBe(old.id);
    expect(Object.keys((await ada.loadState(board.id)).nodes)).toHaveLength(1);
    expect(await Dexie.exists(LEGACY_DB_NAME)).toBe(false);
    expect(await ada.getFile(fileKey)).toBeTruthy();

    const bob = getWhiteboardStore("bob");
    expect(
      Object.keys((await bob.loadState((await bob.getOrCreateDefaultBoard()).id)).nodes),
    ).toHaveLength(0);
  });
});
