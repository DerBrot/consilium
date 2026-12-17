import { memo, useEffect, useRef } from "react";
import { NodeResizer, type Node, type NodeProps } from "@xyflow/react";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import type { NoteNode } from "@consilium/shared";
import { useWhiteboardActions } from "./context.js";

export type NoteFlowNode = Node<{ note: NoteNode }, "note">;

const SAVE_DELAY_MS = 400;

function NoteCardComponent({ id, data, selected }: NodeProps<NoteFlowNode>) {
  const { updateNote, deleteNote } = useWhiteboardActions();
  const { note } = data;
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef<JSONContent | null>(null);

  const flush = () => {
    if (pending.current === undefined) return;
    clearTimeout(pending.current);
    pending.current = undefined;
    updateNote(id, { content: latest.current });
  };

  const editor = useEditor({
    extensions: [StarterKit],
    content: (note.content as JSONContent | null) ?? "",
    editorProps: { attributes: { class: "note-editor", "aria-label": "Note text" } },
    onUpdate: ({ editor }) => {
      latest.current = editor.getJSON();
      clearTimeout(pending.current);
      pending.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    onBlur: () => flush(),
  });

  // Save any pending edit when the note goes away (e.g. the user switches tabs).
  useEffect(
    () => () => {
      if (pending.current === undefined) return;
      clearTimeout(pending.current);
      pending.current = undefined;
      updateNote(id, { content: latest.current });
    },
    [id, updateNote],
  );

  return (
    <div className={`note-card${selected ? " is-selected" : ""}`} data-testid="note-card">
      <NodeResizer isVisible={selected} minWidth={160} minHeight={100} />
      <header className="note-header">
        <span className="note-grip" aria-hidden="true">
          ⠿
        </span>
        <input
          className="note-title nodrag"
          placeholder="Untitled"
          aria-label="Note title"
          defaultValue={note.title}
          onBlur={(e) => {
            if (e.target.value !== note.title) updateNote(id, { title: e.target.value });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
        <button
          className="note-delete nodrag"
          aria-label="Delete note"
          title="Delete note"
          onClick={() => deleteNote(id)}
        >
          ×
        </button>
      </header>
      <EditorContent editor={editor} className="note-body nodrag nowheel" />
    </div>
  );
}

export const NoteCard = memo(NoteCardComponent);
