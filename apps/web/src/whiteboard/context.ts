import { createContext, useContext } from "react";
import type { Area, NoteNode } from "@consilium/shared";
import type { TaskDraft } from "../bridge/draft.js";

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
  /** Opens the dialog that copies something into a project as a task. */
  saveAsTask(draft: TaskDraft): void;
}

export const WhiteboardActionsContext = createContext<WhiteboardActions | null>(null);

export function useWhiteboardActions(): WhiteboardActions {
  const actions = useContext(WhiteboardActionsContext);
  if (!actions) throw new Error("useWhiteboardActions must be used inside a Whiteboard");
  return actions;
}
