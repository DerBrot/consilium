# Data model

The source of truth is [`packages/shared/src`](../packages/shared/src). This page
explains it.

## Planning (server)

```
User ──< ProjectMember >── Project ──< Folder (nested via parentId)
                              │            │
                              └──────< Task >──< Attachment
                                          │
                                   assigneeIds ──> User

Notification: userId, kind, projectId, taskId?, actorId, readAt?
```

- **User.systemRole**: `admin`, `projectCreator` or `member`. Only `admin` and
  `projectCreator` may create projects.
- **ProjectMember.role**: `owner` (manage members, delete project), `editor`
  (create and edit folders and tasks), `viewer` (read only).
- **Folder**: belongs to a project, can be nested, ordered by `position`.
- **Task**: optional folder, status `todo` / `inProgress` / `done`, optional
  due date, any number of assignees who must be project members.
- **Notification**: created when a user is assigned to a task, a task they are
  assigned to changes, or they are added to a project.

## Whiteboard (browser only)

```
Board ──< BoardNode (note | file)
  │          └─ areaId ──> Area
  ├──< Area (nested via parentAreaId, collapsed: boolean)
  └──< Connection (sourceId ──> targetId)
```

- **NoteNode**: title, rich text content (TipTap JSON), colour.
- **collapsed** (notes and files): when true only the card's header is shown;
  `size` keeps the expanded size.
- **FileNode**: metadata only; the bytes live in the local `files` table under `blobKey`.
- **Positions** are relative to the containing area (`areaId` / `parentAreaId`),
  or to the board when there is none.
- **Area**: a resizable box. When `collapsed` is true, every node and nested
  area inside it is hidden and connections to them attach to the collapsed area.
- **Connection**: a link between two nodes or areas, with an optional label.
- **BoardExport**: the versioned file format for backup and import. Version 2
  adds `files` with base64 contents; version 1 files still import.

All ids are UUIDs generated on the client.
