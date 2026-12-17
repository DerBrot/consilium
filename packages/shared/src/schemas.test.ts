import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { Area, BoardNode, Task } from "./index.js";

const id = () => randomUUID();
const now = new Date().toISOString();

describe("shared schemas", () => {
  it("accepts a valid task and applies defaults", () => {
    const task = Task.parse({
      id: id(),
      projectId: id(),
      folderId: null,
      title: "Write spec",
      status: "todo",
      dueDate: null,
      position: 0,
      createdBy: id(),
      createdAt: now,
      updatedAt: now,
    });
    expect(task.assigneeIds).toEqual([]);
    expect(task.description).toBe("");
  });

  it("rejects a task with an empty title", () => {
    const result = Task.safeParse({ title: "   " });
    expect(result.success).toBe(false);
  });

  it("discriminates board nodes by kind", () => {
    const node = BoardNode.parse({
      kind: "note",
      id: id(),
      boardId: id(),
      areaId: null,
      position: { x: 0, y: 0 },
      size: { width: 200, height: 120 },
      createdAt: now,
      updatedAt: now,
      content: { type: "doc" },
      color: null,
    });
    expect(node.kind).toBe("note");
  });

  it("defaults areas to expanded", () => {
    const area = Area.parse({
      id: id(),
      boardId: id(),
      parentAreaId: null,
      title: "Ideas",
      color: null,
      position: { x: 0, y: 0 },
      size: { width: 400, height: 300 },
    });
    expect(area.collapsed).toBe(false);
  });
});
