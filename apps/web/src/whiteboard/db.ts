import Dexie, { type EntityTable } from "dexie";
import {
  BoardExport,
  type Area,
  type Board,
  type BoardNode,
  type Connection,
  type NoteNode,
} from "@consilium/shared";

/**
 * Local-only storage for the private whiteboard. Nothing in here is ever sent to a server.
 */
export class WhiteboardDb extends Dexie {
  boards!: EntityTable<Board, "id">;
  nodes!: EntityTable<BoardNode, "id">;
  areas!: EntityTable<Area, "id">;
  connections!: EntityTable<Connection, "id">;

  constructor(name = "consilium-whiteboard") {
    super(name);
    this.version(1).stores({
      boards: "id",
      nodes: "id, boardId",
      areas: "id, boardId",
      connections: "id, boardId",
    });
  }
}

export const DEFAULT_NOTE_SIZE = { width: 240, height: 180 } as const;

const now = () => new Date().toISOString();

export interface BoardContents {
  board: Board;
  nodes: BoardNode[];
  areas: Area[];
  connections: Connection[];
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

  async createNote(boardId: string, position: { x: number; y: number }): Promise<NoteNode> {
    const note: NoteNode = {
      kind: "note",
      id: crypto.randomUUID(),
      boardId,
      areaId: null,
      position,
      size: { ...DEFAULT_NOTE_SIZE },
      title: "",
      content: null,
      color: null,
      createdAt: now(),
      updatedAt: now(),
    };
    await this.db.nodes.add(note);
    return note;
  }

  /** Applies a partial update to a note and bumps its `updatedAt`. */
  async updateNote(
    id: string,
    patch: Partial<Pick<NoteNode, "title" | "content" | "position" | "size" | "color">>,
  ): Promise<void> {
    await this.db.nodes.update(id, { ...patch, updatedAt: now() });
  }

  async deleteNodes(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.db.transaction("rw", this.db.nodes, this.db.connections, async () => {
      await this.db.nodes.bulkDelete(ids);
      await this.db.connections
        .filter((c) => ids.includes(c.sourceId) || ids.includes(c.targetId))
        .delete();
    });
  }

  async exportBoard(boardId: string): Promise<BoardExport> {
    const contents = await this.loadBoard(boardId);
    return { format: "consilium-board", version: 1, ...contents };
  }

  /**
   * Replaces the contents of `targetBoardId` with an exported board.
   * The data is validated first, so a broken file changes nothing.
   */
  async importBoard(targetBoardId: string, data: unknown): Promise<BoardContents> {
    const parsed = BoardExport.parse(data);
    const fix = <T extends { boardId: string }>(item: T): T => ({
      ...item,
      boardId: targetBoardId,
    });

    await this.db.transaction(
      "rw",
      [this.db.boards, this.db.nodes, this.db.areas, this.db.connections],
      async () => {
        await Promise.all([
          this.db.nodes.where("boardId").equals(targetBoardId).delete(),
          this.db.areas.where("boardId").equals(targetBoardId).delete(),
          this.db.connections.where("boardId").equals(targetBoardId).delete(),
        ]);
        await this.db.nodes.bulkPut(parsed.nodes.map(fix));
        await this.db.areas.bulkPut(parsed.areas.map(fix));
        await this.db.connections.bulkPut(parsed.connections.map(fix));
        await this.db.boards.update(targetBoardId, { name: parsed.board.name, updatedAt: now() });
      },
    );
    return this.loadBoard(targetBoardId);
  }
}

let defaultStore: WhiteboardStore | undefined;

export function getWhiteboardStore(): WhiteboardStore {
  defaultStore ??= new WhiteboardStore(new WhiteboardDb());
  return defaultStore;
}
