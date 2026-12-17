import type { BoardState, ItemId } from "./model.js";

/** Extracts the plain text of a TipTap/ProseMirror JSON document. */
export function plainText(content: unknown): string {
  if (!content || typeof content !== "object") return "";
  const node = content as { text?: unknown; content?: unknown };
  const own = typeof node.text === "string" ? node.text : "";
  const children = Array.isArray(node.content) ? node.content.map(plainText) : [];
  return [own, ...children].filter(Boolean).join(" ");
}

export interface SearchResult {
  id: ItemId;
  kind: "note" | "file" | "area";
  title: string;
  snippet: string;
}

function snippetAround(text: string, index: number, length: number): string {
  const start = Math.max(0, index - 30);
  const end = Math.min(text.length, index + length + 50);
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

export function searchBoard(state: BoardState, query: string, limit = 20): SearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const results: SearchResult[] = [];

  for (const area of Object.values(state.areas)) {
    if (area.title.toLowerCase().includes(q)) {
      results.push({ id: area.id, kind: "area", title: area.title, snippet: "Area" });
    }
  }
  for (const node of Object.values(state.nodes)) {
    if (node.kind === "note") {
      const text = plainText(node.content);
      const inTitle = node.title.toLowerCase().includes(q);
      const at = text.toLowerCase().indexOf(q);
      if (inTitle || at >= 0) {
        results.push({
          id: node.id,
          kind: "note",
          title: node.title || "Untitled",
          snippet: at >= 0 ? snippetAround(text, at, q.length) : text.slice(0, 80),
        });
      }
    } else if (node.fileName.toLowerCase().includes(q)) {
      results.push({ id: node.id, kind: "file", title: node.fileName, snippet: node.mimeType });
    }
  }
  return results.slice(0, limit);
}
