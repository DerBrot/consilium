import Dexie, { type EntityTable } from "dexie";
import {
  BoardExport,
  type Area,
  type Board,
  type BoardNode,
  type Connection,
  type ExportedFile,
} from "@consilium/shared";
import { createState, type BoardState } from "./model.js";

export interface StoredFile {
  key: string;
  blob: Blob;
}

/**
 * Local-only storage for the private whiteboard. Nothing in here is ever sent to a server.
 */
export class WhiteboardDb extends Dexie {
  boards!: EntityTable<Board, "id">;
  nodes!: EntityTable<BoardNode, "id">;
  areas!: EntityTable<Area, "id">;
  connections!: EntityTable<Connection, "id">;
  files!: EntityTable<StoredFile, "key">;

  constructor(name = "consilium-whiteboard") {
    super(name);
    this.version(1).stores({
      boards: "id",
      nodes: "id, boardId",
      areas: "id, boardId",
      connections: "id, boardId",
    });
    this.version(2).stores({ files: "key" });
  }
}

/** Largest file a user can drop on the board. */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

const now = () => new Date().toISOString();

export interface BoardContents {
  board: Board;
  nodes: BoardNode[];
  areas: Area[];
  connections: Connection[];
}

function diff<T>(before: Record<string, T>, after: Record<string, T>) {
  const put = Object.entries(after)
    .filter(([id, item]) => before[id] !== item)
    .map(([, item]) => item);
  const removed = Object.keys(before).filter((id) => !(id in after));
  return { put, removed };
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(data: string): Uint8Array<ArrayBuffer> {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export class WhiteboardStore {
  constructor(private readonly db: WhiteboardDb) {}

  /** Returns the first board, creating one if the user has none yet. */
  async getOrCreateDefaultBoard(): Promise<Board> {
    return this.db.transaction("rw", this.db.boards, async () => {
      const existing = await this.db.boards.toCollection().first();
      if (existing) return existing;
      const board: Board = {
        id: crypto.randomUUID(),
        name: "My board",
        createdAt: now(),
        updatedAt: now(),
      };
      await this.db.boards.add(board);
      return board;
    });
  }

  async loadBoard(boardId: string): Promise<BoardContents> {
    const board = await this.db.boards.get(boardId);
    if (!board) throw new Error(`Board ${boardId} not found`);
    const [nodes, areas, connections] = await Promise.all([
      this.db.nodes.where("boardId").equals(boardId).toArray(),
      this.db.areas.where("boardId").equals(boardId).toArray(),
      this.db.connections.where("boardId").equals(boardId).toArray(),
    ]);
    return { board, nodes, areas, connections };
  }

  async loadState(boardId: string): Promise<BoardState> {
    const c = await this.loadBoard(boardId);
    return createState(boardId, c.nodes, c.areas, c.connections);
  }

  /** Writes only what changed between two states. */
  async saveDiff(before: BoardState, after: BoardState): Promise<void> {
    const nodes = diff(before.nodes, after.nodes);
    const areas = diff(before.areas, after.areas);
    const connections = diff(before.connections, after.connections);
    if ([nodes, areas, connections].every((d) => d.put.length === 0 && d.removed.length === 0)) {
      return;
    }
    await this.db.transaction(
      "rw",
      [this.db.nodes, this.db.areas, this.db.connections, this.db.boards],
      async () => {
        await this.db.nodes.bulkPut(nodes.put);
        await this.db.nodes.bulkDelete(nodes.removed);
        await this.db.areas.bulkPut(areas.put);
        await this.db.areas.bulkDelete(areas.removed);
        await this.db.connections.bulkPut(connections.put);
        await this.db.connections.bulkDelete(connections.removed);
        await this.db.boards.update(after.boardId, { updatedAt: now() });
      },
    );
  }

  async putFile(blob: Blob): Promise<string> {
    if (blob.size > MAX_FILE_BYTES) throw new Error("File too large");
    const key = crypto.randomUUID();
    await this.db.files.put({ key, blob });
    return key;
  }

  async getFile(key: string): Promise<Blob | undefined> {
    return (await this.db.files.get(key))?.blob;
  }

  /**
   * Deletes stored files that no board references any more. Run on load, so that undo within
   * a session can still bring a deleted file back.
   */
  async removeOrphanedFiles(): Promise<number> {
    const nodes = await this.db.nodes.toArray();
    const used = new Set(nodes.flatMap((n) => (n.kind === "file" ? [n.blobKey] : [])));
    const keys = (await this.db.files.toCollection().primaryKeys()) as string[];
    const orphaned = keys.filter((k) => !used.has(k));
    await this.db.files.bulkDelete(orphaned);
    return orphaned.length;
  }

  async exportBoard(boardId: string): Promise<BoardExport> {
    const contents = await this.loadBoard(boardId);
    const files: ExportedFile[] = [];
    for (const node of contents.nodes) {
      if (node.kind !== "file") continue;
      const blob = await this.getFile(node.blobKey);
      if (!blob) continue;
      files.push({
        blobKey: node.blobKey,
        mimeType: node.mimeType,
        dataBase64: toBase64(new Uint8Array(await blob.arrayBuffer())),
      });
    }
    return { format: "consilium-board", version: 2, ...contents, files };
  }

  /**
   * Replaces the contents of `targetBoardId` with an exported board.
   * The data is validated first, so a broken file changes nothing.
   */
  async importBoard(targetBoardId: string, data: unknown): Promise<BoardState> {
    const parsed = BoardExport.parse(data);
    const fix = <T extends { boardId: string }>(item: T): T => ({
      ...item,
      boardId: targetBoardId,
    });
    const files = parsed.files.map((f) => ({
      key: f.blobKey,
      blob: new Blob([fromBase64(f.dataBase64)], { type: f.mimeType }),
    }));

    await this.db.transaction(
      "rw",
      [this.db.boards, this.db.nodes, this.db.areas, this.db.connections, this.db.files],
      async () => {
        await Promise.all([
          this.db.nodes.where("boardId").equals(targetBoardId).delete(),
          this.db.areas.where("boardId").equals(targetBoardId).delete(),
          this.db.connections.where("boardId").equals(targetBoardId).delete(),
        ]);
        await this.db.nodes.bulkPut(parsed.nodes.map(fix));
        await this.db.areas.bulkPut(parsed.areas.map(fix));
        await this.db.connections.bulkPut(parsed.connections.map(fix));
        await this.db.files.bulkPut(files);
        await this.db.boards.update(targetBoardId, { name: parsed.board.name, updatedAt: now() });
      },
    );
    return this.loadState(targetBoardId);
  }
}

let defaultStore: WhiteboardStore | undefined;

export function getWhiteboardStore(): WhiteboardStore {
  defaultStore ??= new WhiteboardStore(new WhiteboardDb());
  return defaultStore;
}
