import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection as FlowConnection,
  type EdgeChangeset,
  type NodeChangeset,
  type OnDelete,
  type OnNodeDrag,
  type Viewport,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { getWhiteboardStore, MAX_FILE_BYTES, type WhiteboardStore } from "./db.js";
import {
  absolutePositionOf,
  addArea,
  addFile,
  addNote,
  align,
  ancestorsOf,
  arrangeArea,
  arrangeInGrid,
  connect,
  deleteItems,
  distribute,
  dropTargetFor,
  hiddenBy,
  moveItem,
  reparent,
  resizeItem,
  setCardCollapsed,
  setConnectionLabel,
  updateArea,
  updateNote,
  visibleSizeOf,
  type Alignment,
  type BoardState,
  type ItemId,
} from "./model.js";
import { emptyHistory, record, redo, undo, type History } from "./history.js";
import { toFlow, type BoardFlowEdge, type BoardFlowNode } from "./flow.js";
import { NoteCard } from "./NoteCard.js";
import { FileCard, INLINE_IMAGE_TYPES } from "./FileCard.js";
import { AreaNode } from "./AreaNode.js";
import { LabeledEdge } from "./LabeledEdge.js";
import { SearchBox } from "./SearchBox.js";
import {
  WhiteboardActionsContext,
  type AreaPatch,
  type NotePatch,
  type WhiteboardActions,
} from "./context.js";
import { downloadBackup, readBackupFile } from "./backup.js";
import * as Icons from "./icons.js";
import { useTheme } from "../theme.js";
import { draftFromCards, type TaskDraft } from "../bridge/draft.js";
import { SaveAsTaskDialog } from "../bridge/SaveAsTaskDialog.js";

const nodeTypes = { note: NoteCard, file: FileCard, area: AreaNode };
const edgeTypes = { labeled: LabeledEdge };
const GRID = 24;

const viewportKey = (boardId: string) => `consilium:viewport:${boardId}`;
const SNAP_KEY = "consilium:snap";

function loadViewport(boardId: string): Viewport | undefined {
  try {
    const raw = localStorage.getItem(viewportKey(boardId));
    return raw ? (JSON.parse(raw) as Viewport) : undefined;
  } catch {
    return undefined;
  }
}

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

async function fileCardSize(file: File): Promise<{ width: number; height: number }> {
  if (!INLINE_IMAGE_TYPES.has(file.type)) return { width: 240, height: 120 };
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 320 / bitmap.width, 320 / bitmap.height);
    const size = {
      width: Math.max(140, Math.round(bitmap.width * scale)),
      height: Math.max(90, Math.round(bitmap.height * scale) + 32),
    };
    bitmap.close();
    return size;
  } catch {
    return { width: 280, height: 220 };
  }
}

function ToolButton(props: {
  label: string;
  onClick(): void;
  children: ReactNode;
  disabled?: boolean;
  pressed?: boolean;
}) {
  return (
    <button
      className="wb-tool"
      title={props.label}
      aria-label={props.label}
      disabled={props.disabled}
      {...(props.pressed !== undefined ? { "aria-pressed": props.pressed } : {})}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}

interface CanvasProps {
  store: WhiteboardStore;
  initial: BoardState;
}

function Canvas({ store, initial }: CanvasProps) {
  const { theme } = useTheme();
  const boardId = initial.boardId;
  const [board, setBoard] = useState(initial);
  const [history, setHistory] = useState<History>(emptyHistory);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [snap, setSnap] = useState(() => localStorage.getItem(SNAP_KEY) === "1");
  const [status, setStatus] = useState<string | null>(null);
  const [draft, setDraft] = useState<TaskDraft | null>(null);

  // `boardRef` is what the user sees right now (including an unfinished drag);
  // `committedRef` is the last state recorded in history and saved to disk.
  const boardRef = useRef(initial);
  const committedRef = useRef(initial);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const historyRef = useRef(history);
  const updateHistory = useCallback((next: History) => {
    historyRef.current = next;
    setHistory(next);
  }, []);

  const { screenToFlowPosition, getViewport, setCenter, getZoom } = useReactFlow();
  const fileInput = useRef<HTMLInputElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const initialViewport = useMemo(() => loadViewport(boardId), [boardId]);
  const fitOnLoad =
    !initialViewport && Object.keys(initial.nodes).length + Object.keys(initial.areas).length > 0;

  const report = useCallback((message: string) => {
    setStatus(message);
    setTimeout(() => setStatus(null), 3000);
  }, []);

  const persist = useCallback(
    (before: BoardState, after: BoardState) => {
      saveQueue.current = saveQueue.current
        .then(() => store.saveDiff(before, after))
        .catch(() => report("Could not save to local storage"));
    },
    [store, report],
  );

  const preview = useCallback((next: BoardState) => {
    boardRef.current = next;
    setBoard(next);
  }, []);

  /** Makes the current or given state permanent: one undo step, saved locally. */
  const commit = useCallback(
    (next: BoardState = boardRef.current) => {
      const previous = committedRef.current;
      if (next === previous) return;
      updateHistory(record(historyRef.current, previous));
      committedRef.current = next;
      persist(previous, next);
      preview(next);
    },
    [persist, preview, updateHistory],
  );

  const apply = useCallback(
    (update: (s: BoardState) => BoardState) => commit(update(boardRef.current)),
    [commit],
  );

  const travel = useCallback(
    (direction: "undo" | "redo") => {
      if (boardRef.current !== committedRef.current) return; // mid-gesture
      const result = (direction === "undo" ? undo : redo)(historyRef.current, committedRef.current);
      if (!result) return;
      const [nextHistory, state] = result;
      persist(committedRef.current, state);
      committedRef.current = state;
      updateHistory(nextHistory);
      preview(state);
    },
    [persist, preview, updateHistory],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || isTypingTarget(e.target)) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        travel("undo");
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        travel("redo");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [travel]);

  const actions = useMemo<WhiteboardActions>(
    () => ({
      updateNote: (id: string, patch: NotePatch) => apply((s) => updateNote(s, id, patch)),
      updateArea: (id: string, patch: AreaPatch) => apply((s) => updateArea(s, id, patch)),
      arrangeArea: (id: string) => apply((s) => arrangeArea(s, id)),
      setCardCollapsed: (id: string, collapsed: boolean) =>
        apply((s) => setCardCollapsed(s, id, collapsed)),
      deleteItems: (ids: string[]) => apply((s) => deleteItems(s, ids)),
      setConnectionLabel: (id: string, label: string) =>
        apply((s) => setConnectionLabel(s, id, label)),
      loadFile: (key: string) => store.getFile(key),
      saveAsTask: (d: TaskDraft) => setDraft(d),
    }),
    [apply, store],
  );

  const flow = useMemo(() => toFlow(board, selected), [board, selected]);

  const selectedItems = useMemo(
    () =>
      [...selected].filter((id) => (board.nodes[id] || board.areas[id]) && !hiddenBy(board, id)),
    [selected, board],
  );

  const viewCenter = useCallback(() => {
    const rect = wrapper.current?.getBoundingClientRect();
    return screenToFlowPosition(
      rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: 0, y: 0 },
    );
  }, [screenToFlowPosition]);

  /** Places a new item and moves it into the area it was created in, if any. */
  const placeNew = useCallback((state: BoardState, id: ItemId) => {
    return reparent(state, id, dropTargetFor(state, id));
  }, []);

  const addNoteAt = useCallback(
    (point: { x: number; y: number }) => {
      const [next, note] = addNote(boardRef.current, point);
      commit(placeNew(next, note.id));
      setSelected(new Set([note.id]));
    },
    [commit, placeNew],
  );

  const addNoteInView = useCallback(() => {
    const c = viewCenter();
    addNoteAt({ x: c.x - 120, y: c.y - 90 });
  }, [addNoteAt, viewCenter]);

  const addAreaAction = useCallback(() => {
    const c = viewCenter();
    const [next, area] = addArea(boardRef.current, { x: c.x - 240, y: c.y - 160 }, selectedItems);
    commit(selectedItems.length > 0 ? next : placeNew(next, area.id));
    setSelected(new Set([area.id]));
  }, [commit, placeNew, selectedItems, viewCenter]);

  const addFiles = useCallback(
    async (files: File[], at?: { x: number; y: number }) => {
      let state = boardRef.current;
      let origin = at ?? viewCenter();
      const added: string[] = [];
      for (const file of files) {
        if (file.size > MAX_FILE_BYTES) {
          report(`${file.name} is larger than 50 MB`);
          continue;
        }
        const size = await fileCardSize(file);
        const blobKey = await store.putFile(file);
        const [next, node] = addFile(
          state,
          { x: origin.x - (at ? 0 : size.width / 2), y: origin.y - (at ? 0 : size.height / 2) },
          {
            fileName: file.name,
            mimeType: file.type || "application/octet-stream",
            sizeBytes: file.size,
            blobKey,
          },
          size,
        );
        state = placeNew(next, node.id);
        added.push(node.id);
        // Lay several files out side by side rather than on top of each other.
        origin = { x: origin.x + size.width + GRID, y: origin.y };
      }
      if (added.length > 0) {
        commit(state);
        setSelected(new Set(added));
      }
    },
    [commit, placeNew, report, store, viewCenter],
  );

  const onNodesChange = useCallback(
    (changes: NodeChangeset<BoardFlowNode>) => {
      const selections = changes.getByType("select");
      if (selections.length > 0) {
        setSelected((current) => {
          const next = new Set(current);
          for (const c of selections) {
            if (c.selected) next.add(c.id);
            else next.delete(c.id);
          }
          return next;
        });
      }

      let state = boardRef.current;
      let finishedResize = false;
      for (const c of changes.getByType("position")) {
        if (c.position) state = moveItem(state, c.id, c.position);
      }
      for (const c of changes.getByType("dimensions")) {
        if (c.resizing === undefined || !c.dimensions) continue; // plain measurement
        if (state.areas[c.id]?.collapsed || state.nodes[c.id]?.collapsed) continue;
        state = resizeItem(state, c.id, c.dimensions);
        if (c.resizing === false) finishedResize = true;
      }
      if (state !== boardRef.current) preview(state);
      if (finishedResize) commit();
    },
    [commit, preview],
  );

  const onEdgesChange = useCallback((changes: EdgeChangeset<BoardFlowEdge>) => {
    const selections = changes.getByType("select");
    if (selections.length === 0) return;
    setSelected((current) => {
      const next = new Set(current);
      for (const c of selections) {
        if (c.selected) next.add(c.id);
        else next.delete(c.id);
      }
      return next;
    });
  }, []);

  const onNodeDragStop: OnNodeDrag<BoardFlowNode> = useCallback(
    (_event, _node, dragged) => {
      let state = boardRef.current;
      for (const n of dragged) state = reparent(state, n.id, dropTargetFor(state, n.id));
      commit(state);
    },
    [commit],
  );

  const onDelete: OnDelete<BoardFlowNode, BoardFlowEdge> = useCallback(
    ({ nodes, edges }) => {
      apply((s) =>
        deleteItems(
          s,
          nodes.map((n) => n.id),
          edges.filter((e) => e.selected).map((e) => e.id),
        ),
      );
    },
    [apply],
  );

  const onConnect = useCallback(
    (c: FlowConnection) => apply((s) => connect(s, c.source, c.target)),
    [apply],
  );

  const reveal = useCallback(
    (id: ItemId) => {
      let state = boardRef.current;
      for (const areaId of ancestorsOf(state, id)) {
        if (state.areas[areaId]?.collapsed) state = updateArea(state, areaId, { collapsed: false });
      }
      commit(state);
      setSelected(new Set([id]));
      const p = absolutePositionOf(state, id);
      const s = visibleSizeOf(state, id);
      void setCenter(p.x + s.width / 2, p.y + s.height / 2, {
        zoom: Math.max(getZoom(), 0.8),
        duration: 400,
      });
    },
    [commit, getZoom, setCenter],
  );

  const exportBoard = useCallback(async () => {
    downloadBackup(await store.exportBoard(boardId));
    report("Backup downloaded");
  }, [store, boardId, report]);

  const importBoard = useCallback(
    async (file: File) => {
      if (!window.confirm("Replace everything on this board with the backup?")) return;
      try {
        const state = await store.importBoard(boardId, await readBackupFile(file));
        committedRef.current = state;
        updateHistory(emptyHistory());
        setSelected(new Set());
        preview(state);
        report("Backup restored");
      } catch {
        report("This file is not a valid Consilium backup");
      }
    },
    [store, boardId, preview, report, updateHistory],
  );

  const alignSelected = (how: Alignment) => apply((s) => align(s, selectedItems, how));
  const multi = selectedItems.length >= 2;
  const selectedCards = selectedItems.flatMap((id) => {
    const node = board.nodes[id];
    return node ? [node] : [];
  });

  return (
    <WhiteboardActionsContext.Provider value={actions}>
      <div
        className="whiteboard"
        ref={wrapper}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) e.preventDefault();
        }}
        onDrop={(e) => {
          if (e.dataTransfer.files.length === 0) return;
          e.preventDefault();
          void addFiles(
            [...e.dataTransfer.files],
            screenToFlowPosition({ x: e.clientX, y: e.clientY }),
          );
        }}
      >
        <ReactFlow<BoardFlowNode, BoardFlowEdge>
          nodes={flow.nodes}
          edges={flow.edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStop={onNodeDragStop}
          onDelete={onDelete}
          onConnect={onConnect}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          connectionMode={ConnectionMode.Loose}
          forceColorMode={theme}
          minZoom={0.1}
          maxZoom={2.5}
          snapToGrid={snap}
          snapGrid={[GRID, GRID]}
          zoomOnDoubleClick={false}
          deleteKeyCode={["Delete", "Backspace"]}
          multiSelectionKeyCode={["Shift", "Meta", "Control"]}
          defaultViewport={initialViewport ?? { x: 0, y: 0, zoom: 1 }}
          fitView={fitOnLoad}
          fitViewOptions={{ maxZoom: 1 }}
          onMoveEnd={() =>
            localStorage.setItem(viewportKey(boardId), JSON.stringify(getViewport()))
          }
          onDoubleClick={(event) => {
            const target = event.target as HTMLElement;
            const onPane = target.classList.contains("react-flow__pane");
            if (!onPane && !target.classList.contains("area-body")) return;
            addNoteAt(screenToFlowPosition({ x: event.clientX, y: event.clientY }));
          }}
        >
          <Background variant={BackgroundVariant.Dots} gap={GRID} size={1.5} />
          <Controls position="bottom-right" style={{ marginRight: 232 }} showInteractive={false} />
          <MiniMap pannable zoomable nodeBorderRadius={8} />

          <Panel position="top-left" className="wb-rail" aria-label="Board tools">
            <ToolButton label="New note (or double-click the board)" onClick={addNoteInView}>
              <Icons.NoteIcon />
            </ToolButton>
            <ToolButton
              label={
                multi || selectedItems.length === 1 ? "Group selection in an area" : "New area"
              }
              onClick={addAreaAction}
            >
              <Icons.AreaIcon />
            </ToolButton>
            <ToolButton label="Add files or images" onClick={() => fileInput.current?.click()}>
              <Icons.FileIcon />
            </ToolButton>
            <span className="wb-rail-sep" />
            <ToolButton
              label="Undo (Ctrl+Z)"
              onClick={() => travel("undo")}
              disabled={history.past.length === 0}
            >
              <Icons.UndoIcon />
            </ToolButton>
            <ToolButton
              label="Redo (Ctrl+Y)"
              onClick={() => travel("redo")}
              disabled={history.future.length === 0}
            >
              <Icons.RedoIcon />
            </ToolButton>
            <span className="wb-rail-sep" />
            <ToolButton
              label="Snap to grid"
              pressed={snap}
              onClick={() => {
                setSnap((s) => {
                  localStorage.setItem(SNAP_KEY, s ? "0" : "1");
                  return !s;
                });
              }}
            >
              <Icons.GridIcon />
            </ToolButton>
            <span className="wb-rail-sep" />
            <ToolButton label="Export backup" onClick={() => void exportBoard()}>
              <Icons.ExportIcon />
            </ToolButton>
            <ToolButton label="Import backup" onClick={() => importInput.current?.click()}>
              <Icons.ImportIcon />
            </ToolButton>
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              data-testid="file-input"
              onChange={(e) => {
                const files = [...(e.target.files ?? [])];
                e.target.value = "";
                if (files.length > 0) void addFiles(files);
              }}
            />
            <input
              ref={importInput}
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

          <Panel position="top-right" className="wb-top-right">
            <span className="wb-privacy">Private · stored only in this browser</span>
            <SearchBox state={board} onSelect={(r) => reveal(r.id)} />
          </Panel>

          {multi && (
            <Panel position="top-center" className="wb-selection" aria-label="Arrange selection">
              <span className="wb-selection-count">{selectedItems.length} selected</span>
              <ToolButton label="Align left" onClick={() => alignSelected("left")}>
                <Icons.AlignLeftIcon />
              </ToolButton>
              <ToolButton
                label="Align centres horizontally"
                onClick={() => alignSelected("centerX")}
              >
                <Icons.AlignCenterXIcon />
              </ToolButton>
              <ToolButton label="Align top" onClick={() => alignSelected("top")}>
                <Icons.AlignTopIcon />
              </ToolButton>
              <ToolButton label="Align centres vertically" onClick={() => alignSelected("centerY")}>
                <Icons.AlignCenterYIcon />
              </ToolButton>
              <ToolButton
                label="Distribute horizontally"
                disabled={selectedItems.length < 3}
                onClick={() => apply((s) => distribute(s, selectedItems, "x"))}
              >
                <Icons.DistributeXIcon />
              </ToolButton>
              <ToolButton
                label="Distribute vertically"
                disabled={selectedItems.length < 3}
                onClick={() => apply((s) => distribute(s, selectedItems, "y"))}
              >
                <Icons.DistributeYIcon />
              </ToolButton>
              <ToolButton
                label="Arrange in a grid"
                onClick={() => apply((s) => arrangeInGrid(s, selectedItems))}
              >
                <Icons.ArrangeIcon />
              </ToolButton>
              <ToolButton label="Group in an area" onClick={addAreaAction}>
                <Icons.AreaIcon />
              </ToolButton>
              {selectedCards.length > 0 && (
                <>
                  <span className="wb-rail-sep" />
                  <ToolButton
                    label="Save selection as one task"
                    onClick={() => setDraft(draftFromCards(selectedCards))}
                  >
                    <Icons.TaskIcon />
                  </ToolButton>
                </>
              )}
            </Panel>
          )}

          {flow.nodes.length === 0 && (
            <Panel position="top-center" className="wb-hint">
              Double-click anywhere to create a note, or drop files here
            </Panel>
          )}
          {status && (
            <Panel position="bottom-center" className="wb-status" role="status">
              {status}
            </Panel>
          )}
        </ReactFlow>
      </div>
      {draft && (
        <SaveAsTaskDialog
          draft={draft}
          loadFile={actions.loadFile}
          onClose={() => setDraft(null)}
        />
      )}
    </WhiteboardActionsContext.Provider>
  );
}

/** The signed-in account's private whiteboard. `store` replaces the account's store in tests. */
export default function Whiteboard({
  userId,
  store: given,
}: {
  userId: string;
  store?: WhiteboardStore;
}) {
  const store = given ?? getWhiteboardStore(userId);
  const [state, setState] = useState<BoardState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    store
      .getOrCreateDefaultBoard()
      .then(async (board) => {
        await store.removeOrphanedFiles();
        return store.loadState(board.id);
      })
      .then((s) => !cancelled && setState(s))
      .catch(() => !cancelled && setError("Your browser does not allow local storage."));
    return () => {
      cancelled = true;
    };
  }, [store]);

  if (error) return <p className="wb-message">{error}</p>;
  if (!state) return <p className="wb-message">Loading your board…</p>;

  return (
    <ReactFlowProvider>
      <Canvas store={store} initial={state} />
    </ReactFlowProvider>
  );
}
