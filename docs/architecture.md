# Architecture

## Storage model: hybrid

Consilium separates data by who needs to see it.

| Area       | Where it is stored                                            | Who can read it                          |
| ---------- | ------------------------------------------------------------- | ---------------------------------------- |
| Whiteboard | The user's browser only (IndexedDB, files in OPFS)            | Only the user on that device             |
| Planning   | PostgreSQL on a server run by the operator or an organisation | Project members, and the server operator |

The whiteboard never syncs. The only way data leaves it is an explicit
**Save as task** action, which sends a copy of the selected text, note or file
to a project. The UI must make that clear every time.

Organisations that do not want their planning data on a public instance can run
the server themselves (Docker Compose, Phase 7). End-to-end encryption of
projects is a later option (Phase 8); the data model uses client-generated UUIDs
so that this stays possible.

Local data is lost if the user clears their browser data, so the whiteboard
offers export/import of each board as a backup file, including file contents.

## Whiteboard internals

- `model.ts` holds the board as an immutable `BoardState` with pure functions
  for every change (add, move, reparent, collapse, connect, align, ...).
- `flow.ts` turns that state into React Flow nodes and edges. Items inside a
  collapsed area are hidden and their connections are drawn from the area.
- `Whiteboard.tsx` keeps the visible state and the last committed state.
  Every finished action commits once: it becomes one undo step and only the
  changed records are written to IndexedDB.
- Uploaded files are only ever shown inline if they are common image types.
  Everything else can be downloaded but is never opened in the app, so a
  malicious HTML or SVG file cannot run code.

## Components

```
Browser
 ├─ apps/web (React, Vite)
 │   ├─ Planning UI ──────── HTTPS / WebSocket ──┐
 │   └─ Whiteboard (React Flow, TipTap)          │
 │        └─ IndexedDB (Dexie), files as Blobs   │
 │           optional Web Crypto encryption      │
 │                                               ▼
Server                                      apps/server (Fastify)
                                             ├─ Auth (Argon2, session cookies)
                                             ├─ Projects, folders, tasks
                                             ├─ Notifications (WebSocket)
                                             └─ PostgreSQL (Drizzle)
```

`packages/shared` holds the data model as Zod schemas. The server validates
every request body with them and the web app uses the same types.

## Technology choices

| Concern       | Choice                    | Reason                                                  |
| ------------- | ------------------------- | ------------------------------------------------------- |
| Language      | TypeScript everywhere     | One language, shared types, compile-time checks         |
| UI            | React + Vite              | Large ecosystem, fast tooling                           |
| Canvas        | React Flow (xyflow, MIT)  | Node graph with edges, groups, zoom and pan             |
| Rich text     | TipTap                    | Text selection hooks for "Save as task"                 |
| Local storage | IndexedDB via Dexie, OPFS | Built into browsers, handles larger files               |
| Local crypto  | Web Crypto API            | Built in, no third-party crypto code                    |
| API           | Fastify                   | Fast, small, good TypeScript support                    |
| Database      | PostgreSQL + Drizzle      | Reliable relational store for projects, roles and tasks |
| Realtime      | WebSockets                | Instant notifications on assignment                     |
| Validation    | Zod                       | One schema for client and server                        |
| Deployment    | Docker Compose + Caddy    | Simple self-hosting with automatic HTTPS                |
| Tests         | Vitest, later Playwright  | Unit tests now, browser tests once there is UI to drive |
