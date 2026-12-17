import { memo, useEffect, useRef, useState } from "react";
import { NodeResizer, type NodeProps } from "@xyflow/react";
import { EditorContent, useEditor, type Editor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useWhiteboardActions } from "./context.js";
import { ColorPicker } from "./ColorPicker.js";
import { DEFAULT_NOTE_COLOR } from "./colors.js";
import { Pins } from "./Pins.js";
import type { NoteFlowNode } from "./flow.js";
import { InfoPanel, WindowDots, formatDate, useInfoToggle } from "./CardChrome.js";
import { plainText } from "./search.js";
import { TaskIcon } from "./icons.js";
import { draftFromNote } from "../bridge/draft.js";

const SAVE_DELAY_MS = 400;
const EMPTY_DOC: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

function NoteCardComponent({ id, data, selected }: NodeProps<NoteFlowNode>) {
  const { updateNote, deleteItems, setCardCollapsed, saveAsTask } = useWhiteboardActions();
  const { note, info } = data;
  const { infoOpen, toggleInfo, closeInfo } = useInfoToggle();
  const collapsed = !!note.collapsed;
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef<JSONContent | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  /** Where to show "Save as task" above selected text, in card coordinates. */
  const [bubble, setBubble] = useState<{ x: number; y: number } | null>(null);

  const placeBubble = (ed: Editor) => {
    const { from, to, empty } = ed.state.selection;
    const card = cardRef.current;
    if (empty || !card || !ed.state.doc.textBetween(from, to, "\n").trim()) {
      setBubble(null);
      return;
    }
    try {
      const start = ed.view.coordsAtPos(from);
      const rect = card.getBoundingClientRect();
      // The board may be zoomed: convert screen pixels back to the card's own pixels.
      const scale = card.offsetWidth ? rect.width / card.offsetWidth : 1;
      const x = Math.max(4, Math.min((start.left - rect.left) / scale, card.offsetWidth - 120));
      const above = (start.top - rect.top) / scale - 38;
      // Never cover the title bar: show the button below the selection instead.
      const below = (ed.view.coordsAtPos(to).bottom - rect.top) / scale + 6;
      setBubble({ x, y: above >= 48 ? above : below });
    } catch {
      setBubble({ x: 12, y: 48 });
    }
  };

  const saveSelection = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    saveAsTask(draftFromNote(note, editor.state.doc.textBetween(from, to, "\n")));
    setBubble(null);
  };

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
    onSelectionUpdate: ({ editor }) => placeBubble(editor),
    onBlur: () => {
      flush();
      setBubble(null);
    },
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
  const text = plainText(note.content);
  const words = text.split(/\s+/).filter(Boolean).length;

  return (
    <div
      ref={cardRef}
      className={`card note-card${selected ? " is-selected" : ""}${collapsed ? " is-collapsed" : ""}`}
      style={{ ["--card-color" as string]: color }}
      data-testid="note-card"
    >
      <NodeResizer isVisible={selected && !collapsed} minWidth={180} minHeight={110} />
      <Pins />
      <header className="card-header">
        <WindowDots
          kind="note"
          collapsed={collapsed}
          infoOpen={infoOpen}
          onClose={() => deleteItems([id])}
          onToggleCollapse={() => setCardCollapsed(id, !collapsed)}
          onToggleInfo={toggleInfo}
        />
        <input
          // Remount when the title changes from outside (e.g. undo).
          key={note.title}
          className="card-title nodrag"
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
          className="card-action nodrag"
          aria-label="Save note as task"
          title="Save note as task"
          onClick={() => saveAsTask(draftFromNote(note))}
        >
          <TaskIcon />
        </button>
        <ColorPicker value={color} onChange={(c) => updateNote(id, { color: c })} />
      </header>
      <EditorContent editor={editor} className="note-body nodrag nowheel" hidden={collapsed} />
      {bubble && !collapsed && (
        <button
          className="selection-bubble nodrag"
          style={{ left: bubble.x, top: bubble.y }}
          // Keep the text selected while clicking.
          onMouseDown={(e) => e.preventDefault()}
          onClick={saveSelection}
        >
          <TaskIcon />
          Save as task
        </button>
      )}
      {infoOpen && (
        <InfoPanel
          info={info}
          onClose={closeInfo}
          rows={[
            ["Created", formatDate(note.createdAt)],
            ["Last edited", formatDate(note.updatedAt)],
            ["Words", String(words)],
            ["Characters", String(text.length)],
          ]}
        />
      )}
    </div>
  );
}

export const NoteCard = memo(NoteCardComponent);
