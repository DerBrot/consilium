import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type NodeChangeset,
  type Viewport,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { BoardNode, NoteNode } from "@consilium/shared";
import { getWhiteboardStore, type BoardContents, type WhiteboardStore } from "./db.js";
import { NoteCard, type NoteFlowNode } from "./NoteCard.js";
import { WhiteboardActionsContext, type NotePatch, type WhiteboardActions } from "./context.js";
import { downloadBackup, readBackupFile } from "./backup.js";

const nodeTypes = { note: NoteCard };

function toFlowNode(note: NoteNode): NoteFlowNode {
  return {
    id: note.id,
    type: "note",
    position: note.position,
    width: note.size.width,
    height: note.size.height,
    data: { note },
    dragHandle: ".note-header",
  };
}

function notesOf(nodes: BoardNode[]): NoteNode[] {
  return nodes.filter((n): n is NoteNode => n.kind === "note");
}

const viewportKey = (boardId: string) => `consilium:viewport:${boardId}`;

function loadViewport(boardId: string): Viewport | undefined {
  try {
    const raw = localStorage.getItem(viewportKey(boardId));
    return raw ? (JSON.parse(raw) as Viewport) : undefined;
  } catch {
    return undefined;
  }
}

interface CanvasProps {
  store: WhiteboardStore;
  initial: BoardContents;
}

function Canvas({ store, initial }: CanvasProps) {
  const boardId = initial.board.id;
  const [nodes, setNodes] = useState<NoteFlowNode[]>(() => notesOf(initial.nodes).map(toFlowNode));
  const [status, setStatus] = useState<string | null>(null);
  const { screenToFlowPosition, getViewport } = useReactFlow();
  const fileInput = useRef<HTMLInputElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const initialViewport = useMemo(() => loadViewport(boardId), [boardId]);
  // Only fit the view on load when there is something to fit; on an empty board React Flow
  // would otherwise jump to the first note the user creates.
  const fitOnLoad = !initialViewport && initial.nodes.length > 0;

  const report = useCallback((message: string) => {
    setStatus(message);
    setTimeout(() => setStatus(null), 3000);
  }, []);

  const removeNotes = useCallback(
    (ids: string[]) => {
      setNodes((current) => current.filter((n) => !ids.includes(n.id)));
      void store.deleteNodes(ids);
    },
    [store],
  );

  const actions = useMemo<WhiteboardActions>(
    () => ({
      updateNote(id: string, patch: NotePatch) {
        setNodes((current) =>
          current.map((n) =>
            n.id === id ? { ...n, data: { note: { ...n.data.note, ...patch } } } : n,
          ),
        );
        void store.updateNote(id, patch);
      },
      deleteNote(id: string) {
        removeNotes([id]);
      },
    }),
    [store, removeNotes],
  );

  const onNodesChange = useCallback(
    (changes: NodeChangeset<NoteFlowNode>) => {
      setNodes((current) => changes.applyTo(current));

      for (const change of changes.getByType("position")) {
        if (change.dragging === false && change.position) {
          void store.updateNote(change.id, { position: change.position });
        }
      }
      for (const change of changes.getByType("dimensions")) {
        if (change.resizing === false && change.dimensions) {
          void store.updateNote(change.id, { size: change.dimensions });
        }
      }
      const removed = changes.getByType("remove").map((c) => c.id);
      if (removed.length > 0) void store.deleteNodes(removed);
    },
    [store],
  );

  const addNoteAt = useCallback(
    async (position: { x: number; y: number }) => {
      const note = await store.createNote(boardId, position);
      setNodes((current) => [
        ...current.map((n) => ({ ...n, selected: false })),
        { ...toFlowNode(note), selected: true },
      ]);
    },
    [store, boardId],
  );

  const addNoteInView = useCallback(() => {
    const rect = wrapper.current?.getBoundingClientRect();
    const center = rect
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : { x: 0, y: 0 };
    const point = screenToFlowPosition(center);
    void addNoteAt({ x: point.x - 120, y: point.y - 90 });
  }, [addNoteAt, screenToFlowPosition]);

  const exportBoard = useCallback(async () => {
    downloadBackup(await store.exportBoard(boardId));
    report("Backup downloaded");
  }, [store, boardId, report]);

  const importBoard = useCallback(
    async (file: File) => {
      if (!window.confirm("Replace everything on this board with the backup?")) return;
      try {
        const contents = await store.importBoard(boardId, await readBackupFile(file));
        setNodes(notesOf(contents.nodes).map(toFlowNode));
        report("Backup restored");
      } catch {
        report("This file is not a valid Consilium backup");
      }
    },
    [store, boardId, report],
  );

  return (
    <WhiteboardActionsContext.Provider value={actions}>
      <div className="whiteboard" ref={wrapper}>
        <ReactFlow<NoteFlowNode>
          nodes={nodes}
          onNodesChange={onNodesChange}
          nodeTypes={nodeTypes}
          forceColorMode="dark"
          minZoom={0.1}
          maxZoom={2.5}
          zoomOnDoubleClick={false}
          deleteKeyCode={["Delete", "Backspace"]}
          defaultViewport={initialViewport ?? { x: 0, y: 0, zoom: 1 }}
          fitView={fitOnLoad}
          fitViewOptions={{ maxZoom: 1 }}
          onMoveEnd={() =>
            localStorage.setItem(viewportKey(boardId), JSON.stringify(getViewport()))
          }
          onDoubleClick={(event) => {
            const target = event.target as HTMLElement;
            if (!target.classList.contains("react-flow__pane")) return;
            void addNoteAt(screenToFlowPosition({ x: event.clientX, y: event.clientY }));
          }}
          proOptions={{ hideAttribution: false }}
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} />
          <Controls />
          <MiniMap pannable zoomable />
          <Panel position="top-left" className="wb-toolbar">
            <button onClick={addNoteInView}>+ Note</button>
            <button onClick={() => void exportBoard()}>Export</button>
            <button onClick={() => fileInput.current?.click()}>Import</button>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              hidden
              data-testid="import-input"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void importBoard(file);
              }}
            />
          </Panel>
          <Panel position="top-right" className="wb-privacy">
            Private · stored only in this browser
          </Panel>
          {nodes.length === 0 && (
            <Panel position="top-center" className="wb-hint">
              Double-click anywhere to create a note
            </Panel>
          )}
          {status && (
            <Panel position="bottom-center" className="wb-status" role="status">
              {status}
            </Panel>
          )}
        </ReactFlow>
      </div>
    </WhiteboardActionsContext.Provider>
  );
}

export default function Whiteboard({ store = getWhiteboardStore() }: { store?: WhiteboardStore }) {
  const [contents, setContents] = useState<BoardContents | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    store
      .getOrCreateDefaultBoard()
      .then((board) => store.loadBoard(board.id))
      .then((c) => !cancelled && setContents(c))
      .catch(() => !cancelled && setError("Your browser does not allow local storage."));
    return () => {
      cancelled = true;
    };
  }, [store]);

  if (error) return <p className="wb-message">{error}</p>;
  if (!contents) return <p className="wb-message">Loading your board…</p>;

  return (
    <ReactFlowProvider>
      <Canvas store={store} initial={contents} />
    </ReactFlowProvider>
  );
}
