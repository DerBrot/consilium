import { createContext, useContext } from "react";
import type { NoteNode } from "@consilium/shared";

export type NotePatch = Partial<Pick<NoteNode, "title" | "content">>;

export interface WhiteboardActions {
  updateNote(id: string, patch: NotePatch): void;
  deleteNote(id: string): void;
}

export const WhiteboardActionsContext = createContext<WhiteboardActions | null>(null);

export function useWhiteboardActions(): WhiteboardActions {
  const actions = useContext(WhiteboardActionsContext);
  if (!actions) throw new Error("useWhiteboardActions must be used inside a Whiteboard");
  return actions;
}
