import { useState } from "react";
import type { Folder, Task } from "@consilium/shared";
import { InlineAdd } from "./ProjectView.js";

export type FolderFilter = "all" | "unsorted" | string;

interface Props {
  folders: Folder[];
  tasks: Task[];
  selected: FolderFilter;
  canEdit: boolean;
  onSelect(filter: FolderFilter): void;
  onCreate(name: string, parentId: string | null): void;
  onRename(id: string, name: string): void;
  onDelete(id: string): void;
}

/** Folders of a project as a tree, with task counts. */
export function FolderTree(props: Props) {
  const { folders, tasks, selected, canEdit, onSelect, onCreate } = props;
  const [adding, setAdding] = useState<string | null | false>(false);
  const open = (folderId: string | null) =>
    tasks.filter((t) => t.folderId === folderId && t.status !== "done").length;

  return (
    <nav className="folder-tree" aria-label="Folders">
      <button
        className="folder-row"
        aria-current={selected === "all"}
        onClick={() => onSelect("all")}
      >
        <span className="folder-name">All tasks</span>
        <span className="folder-count">{tasks.filter((t) => t.status !== "done").length}</span>
      </button>
      <button
        className="folder-row"
        aria-current={selected === "unsorted"}
        onClick={() => onSelect("unsorted")}
      >
        <span className="folder-name">Unsorted</span>
        <span className="folder-count">{open(null)}</span>
      </button>
      <div className="folder-divider" />
      <FolderLevel
        {...props}
        parentId={null}
        depth={0}
        adding={adding}
        setAdding={setAdding}
        count={open}
      />
      {canEdit &&
        (adding === null ? (
          <InlineAdd
            label="Folder name"
            placeholder="Folder name"
            autoFocus
            onSubmit={(name) => {
              onCreate(name, null);
              setAdding(false);
            }}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <button className="folder-add" onClick={() => setAdding(null)}>
            + New folder
          </button>
        ))}
      {folders.length === 0 && !canEdit && <p className="muted small">No folders yet.</p>}
    </nav>
  );
}

function FolderLevel(
  props: Props & {
    parentId: string | null;
    depth: number;
    adding: string | null | false;
    setAdding(value: string | null | false): void;
    count(folderId: string | null): number;
  },
) {
  const { folders, parentId, depth, selected, canEdit, onSelect, onCreate, onRename, onDelete } =
    props;
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const children = folders.filter((f) => f.parentId === parentId);

  return (
    <ul className="folder-level" role="list">
      {children.map((f) => (
        <li key={f.id}>
          {renaming === f.id ? (
            <RenameField
              value={f.name}
              onDone={(name) => {
                if (name && name !== f.name) onRename(f.id, name);
                setRenaming(null);
              }}
            />
          ) : (
            <div className="folder-item" style={{ paddingLeft: depth * 14 }}>
              <button
                className="folder-row"
                aria-current={selected === f.id}
                onClick={() => onSelect(f.id)}
                onDoubleClick={() => canEdit && setRenaming(f.id)}
              >
                <FolderIcon />
                <span className="folder-name">{f.name}</span>
                <span className="folder-count">{props.count(f.id)}</span>
              </button>
              {canEdit && (
                <span className="folder-actions">
                  <button
                    aria-label={`New folder in ${f.name}`}
                    title="New subfolder"
                    onClick={() => props.setAdding(f.id)}
                  >
                    +
                  </button>
                  <button
                    aria-label={`Rename ${f.name}`}
                    title="Rename"
                    onClick={() => setRenaming(f.id)}
                  >
                    ✎
                  </button>
                  {confirmDelete === f.id ? (
                    <button
                      className="danger"
                      aria-label={`Confirm deleting ${f.name}`}
                      title="Subfolders are deleted too. Tasks move to Unsorted."
                      onClick={() => onDelete(f.id)}
                      onBlur={() => setConfirmDelete(null)}
                      autoFocus
                    >
                      Delete?
                    </button>
                  ) : (
                    <button
                      aria-label={`Delete ${f.name}`}
                      title="Delete folder"
                      onClick={() => setConfirmDelete(f.id)}
                    >
                      ×
                    </button>
                  )}
                </span>
              )}
            </div>
          )}
          {props.adding === f.id && (
            <div style={{ paddingLeft: (depth + 1) * 14 }}>
              <InlineAdd
                label="Subfolder name"
                placeholder="Subfolder name"
                autoFocus
                onSubmit={(name) => {
                  onCreate(name, f.id);
                  props.setAdding(false);
                }}
                onCancel={() => props.setAdding(false)}
              />
            </div>
          )}
          <FolderLevel {...props} parentId={f.id} depth={depth + 1} />
        </li>
      ))}
    </ul>
  );
}

function RenameField({ value, onDone }: { value: string; onDone(name: string): void }) {
  const [name, setName] = useState(value);
  return (
    <form
      className="inline-add"
      onSubmit={(e) => {
        e.preventDefault();
        onDone(name.trim());
      }}
    >
      <input
        aria-label="Folder name"
        value={name}
        maxLength={120}
        autoFocus
        onChange={(e) => setName(e.target.value)}
        onBlur={() => onDone(name.trim())}
        onKeyDown={(e) => e.key === "Escape" && onDone(value)}
      />
    </form>
  );
}

const FolderIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.5h7.5A2.5 2.5 0 0 1 21 10v6.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z" />
  </svg>
);
