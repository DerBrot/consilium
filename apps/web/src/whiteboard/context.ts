import { createContext, useContext } from "react";
import type { Area, NoteNode } from "@consilium/shared";

export type NotePatch = Partial<Pick<NoteNode, "title" | "content" | "color">>;
export type AreaPatch = Partial<Pick<Area, "title" | "color" | "collapsed">>;

export interface WhiteboardActions {
  updateNote(id: string, patch: NotePatch): void;
  updateArea(id: string, patch: AreaPatch): void;
  arrangeArea(id: string): void;
  setCardCollapsed(id: string, collapsed: boolean): void;
  deleteItems(ids: string[]): void;
  setConnectionLabel(id: string, label: string): void;
  loadFile(blobKey: string): Promise<Blob | undefined>;
}

export const WhiteboardActionsContext = createContext<WhiteboardActions | null>(null);

export function useWhiteboardActions(): WhiteboardActions {
  const actions = useContext(WhiteboardActionsContext);
  if (!actions) throw new Error("useWhiteboardActions must be used inside a Whiteboard");
  return actions;
}
