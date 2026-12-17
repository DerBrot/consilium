import { useMemo, useState } from "react";
import { searchBoard, type SearchResult } from "./search.js";
import type { BoardState } from "./model.js";

interface Props {
  state: BoardState;
  onSelect(result: SearchResult): void;
}

const KIND_LABEL = { note: "Note", file: "File", area: "Area" } as const;

export function SearchBox({ state, onSelect }: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const results = useMemo(() => searchBoard(state, query), [state, query]);

  return (
    <div
      className="wb-search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <input
        type="search"
        placeholder="Search board…"
        aria-label="Search board"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results[0]) onSelect(results[0]);
          if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && query.trim() && (
        <ul className="wb-search-results" role="listbox" aria-label="Search results">
          {results.length === 0 && <li className="wb-search-empty">No matches</li>}
          {results.map((r) => (
            <li key={r.id}>
              <button role="option" aria-selected={false} onClick={() => onSelect(r)}>
                <span className="wb-search-kind">{KIND_LABEL[r.kind]}</span>
                <span className="wb-search-title">{r.title || "Untitled"}</span>
                <span className="wb-search-snippet">{r.snippet}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
