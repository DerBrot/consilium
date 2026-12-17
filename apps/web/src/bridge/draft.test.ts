import { describe, expect, it } from "vitest";
import type { FileNode, NoteNode } from "@consilium/shared";
import { draftFromCards, draftFromFile, draftFromNote, noteText, titleFrom } from "./draft.js";

const doc = {
  type: "doc",
  content: [
    { type: "heading", content: [{ type: "text", text: "Launch" }] },
    { type: "paragraph", content: [{ type: "text", text: "Call the printer" }] },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [{ type: "paragraph", content: [{ type: "text", text: "flyers" }] }],
        },
        {
          type: "listItem",
          content: [{ type: "paragraph", content: [{ type: "text", text: "posters" }] }],
        },
      ],
    },
  ],
};

const note = (title: string, content: unknown = doc) =>
  ({ kind: "note", title, content }) as NoteNode;
const file = (fileName: string) => ({ kind: "file", fileName }) as FileNode;

describe("task drafts", () => {
  it("keeps one line per block", () => {
    expect(noteText(doc)).toBe("Launch\nCall the printer\n- flyers\n- posters");
  });

  it("shortens long titles at a word", () => {
    const t = titleFrom(`${"word ".repeat(40)}`);
    expect(t.length).toBeLessThanOrEqual(120);
    expect(t.endsWith("word…")).toBe(true);
    expect(titleFrom("\n\n- first item\nsecond")).toBe("first item");
  });

  it("uses the note title, or the selection", () => {
    expect(draftFromNote(note("Plan"))).toEqual({
      title: "Plan",
      description: "Launch\nCall the printer\n- flyers\n- posters",
      files: [],
    });
    expect(draftFromNote(note(""))).toMatchObject({ title: "Launch" });
    expect(draftFromNote(note("Plan"), "  Call the printer ")).toEqual({
      title: "Call the printer",
      description: "",
      files: [],
    });
    expect(draftFromNote(note("Plan"), "Call\nthe printer")).toMatchObject({
      title: "Call",
      description: "Call\nthe printer",
    });
  });

  it("turns files and selections into one task", () => {
    expect(draftFromFile(file("Budget 2027.xlsx")).title).toBe("Budget 2027");
    const d = draftFromCards([file("a.pdf"), note("Plan"), note("", { type: "doc" })]);
    expect(d.title).toBe("Plan");
    expect(d.files).toHaveLength(1);
    expect(d.description.startsWith("Plan\nLaunch")).toBe(true);
    expect(draftFromCards([file("a.pdf")]).title).toBe("a");
  });
});
