import type { FileNode, NoteNode } from "@consilium/shared";

/** What the whiteboard offers to save as a task. Nothing leaves the browser until confirmed. */
export interface TaskDraft {
  title: string;
  description: string;
  files: FileNode[];
}

const TITLE_MAX = 120;
const DESCRIPTION_MAX = 20000;

interface PmNode {
  type?: string;
  text?: string;
  content?: PmNode[];
}

/** Text of a note with one line per paragraph, heading and list item. */
export function noteText(content: unknown): string {
  const lines: string[] = [];
  const walk = (node: PmNode, prefix: string) => {
    if (node.type === "text") return;
    const children = Array.isArray(node.content) ? node.content : [];
    if (node.type === "bulletList" || node.type === "orderedList") {
      children.forEach((item, i) => walk(item, node.type === "orderedList" ? `${i + 1}. ` : "- "));
      return;
    }
    if (children.length > 0 && children.every((c) => c.type === "text" || c.type === "hardBreak")) {
      lines.push(
        prefix + children.map((c) => (c.type === "hardBreak" ? "\n" : (c.text ?? ""))).join(""),
      );
      return;
    }
    if (children.length === 0 && node.type === "paragraph") {
      lines.push("");
      return;
    }
    children.forEach((c, i) => walk(c, i === 0 ? prefix : prefix.replace(/./g, " ")));
  };
  if (content && typeof content === "object") walk(content as PmNode, "");
  return lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** A short title: the first non-empty line, shortened at a word where possible. */
export function titleFrom(text: string): string {
  const line = (text.split("\n").find((l) => l.trim()) ?? "").replace(/^(- |\d+\. )/, "").trim();
  if (line.length <= TITLE_MAX) return line;
  const cut = line.slice(0, TITLE_MAX - 1);
  const space = cut.lastIndexOf(" ");
  return `${space > TITLE_MAX / 2 ? cut.slice(0, space) : cut}…`;
}

/** A whole note, or only the text selected in it. */
export function draftFromNote(note: NoteNode, selection?: string): TaskDraft {
  const selected = selection?.trim();
  const text = selected || noteText(note.content);
  const title = selected ? titleFrom(selected) : note.title.trim() || titleFrom(text);
  const description = title === text.trim() ? "" : text;
  return { title, description: description.slice(0, DESCRIPTION_MAX), files: [] };
}

export function draftFromFile(file: FileNode): TaskDraft {
  return {
    title: titleFrom(file.fileName.replace(/\.[^.]+$/, "") || file.fileName),
    description: "",
    files: [file],
  };
}

/** Several selected cards become one task: notes make up the description, files are attached. */
export function draftFromCards(cards: (NoteNode | FileNode)[]): TaskDraft {
  const notes = cards.filter((c): c is NoteNode => c.kind === "note");
  const files = cards.filter((c): c is FileNode => c.kind === "file");
  const parts = notes.map((n) => {
    const text = noteText(n.content);
    return n.title.trim() ? `${n.title.trim()}\n${text}`.trim() : text;
  });
  const first = notes[0];
  const title =
    (first && (first.title.trim() || titleFrom(noteText(first.content)))) ||
    (files[0] ? draftFromFile(files[0]).title : "");
  return {
    title,
    description: parts.filter(Boolean).join("\n\n").slice(0, DESCRIPTION_MAX),
    files,
  };
}
