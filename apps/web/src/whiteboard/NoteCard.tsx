import { memo, useEffect, useRef } from "react";
import { NodeResizer, type NodeProps } from "@xyflow/react";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useWhiteboardActions } from "./context.js";
import { ColorPicker } from "./ColorPicker.js";
import { DEFAULT_NOTE_COLOR } from "./colors.js";
import { Pins } from "./Pins.js";
import type { NoteFlowNode } from "./flow.js";

const SAVE_DELAY_MS = 400;
const EMPTY_DOC: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

function NoteCardComponent({ id, data, selected }: NodeProps<NoteFlowNode>) {
  const { updateNote, deleteItems } = useWhiteboardActions();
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

  // Follow outside changes such as undo, unless the user is typing in this note.
  useEffect(() => {
    if (!editor || editor.isFocused || pending.current !== undefined) return;
    const wanted = (note.content as JSONContent | null) ?? EMPTY_DOC;
    if (JSON.stringify(editor.getJSON()) !== JSON.stringify(wanted)) {
      editor.commands.setContent(wanted, { emitUpdate: false });
    }
  }, [editor, note.content]);

  // Save any pending edit when the note goes away.
  useEffect(
    () => () => {
      if (pending.current === undefined) return;
      clearTimeout(pending.current);
      pending.current = undefined;
      updateNote(id, { content: latest.current });
    },
    [id, updateNote],
  );

  const color = note.color ?? DEFAULT_NOTE_COLOR;

  return (
    <div className={`note-card${selected ? " is-selected" : ""}`} data-testid="note-card">
      <NodeResizer isVisible={selected} minWidth={160} minHeight={100} />
      <Pins />
      <header className="note-header" style={{ background: color }}>
        <span className="note-grip" aria-hidden="true">
          ⠿
        </span>
        <input
          // Remount when the title changes from outside (e.g. undo).
          key={note.title}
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
        <ColorPicker value={color} onChange={(c) => updateNote(id, { color: c })} />
        <button
          className="card-delete nodrag"
          aria-label="Delete note"
          title="Delete note"
          onClick={() => deleteItems([id])}
        >
          ×
        </button>
      </header>
      <EditorContent editor={editor} className="note-body nodrag nowheel" />
    </div>
  );
}

export const NoteCard = memo(NoteCardComponent);
