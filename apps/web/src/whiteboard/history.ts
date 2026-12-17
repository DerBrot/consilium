import type { BoardState } from "./model.js";

export interface History {
  past: BoardState[];
  future: BoardState[];
}

export const HISTORY_LIMIT = 100;

export const emptyHistory = (): History => ({ past: [], future: [] });

/** Records `previous` as an undo step before a new committed state. */
export function record(history: History, previous: BoardState): History {
  return { past: [...history.past, previous].slice(-HISTORY_LIMIT), future: [] };
}

export function undo(history: History, current: BoardState): [History, BoardState] | null {
  const previous = history.past.at(-1);
  if (!previous) return null;
  return [{ past: history.past.slice(0, -1), future: [current, ...history.future] }, previous];
}

export function redo(history: History, current: BoardState): [History, BoardState] | null {
  const next = history.future[0];
  if (!next) return null;
  return [{ past: [...history.past, current], future: history.future.slice(1) }, next];
}
