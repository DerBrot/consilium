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

The whole app, the whiteboard included, is only shown after signing in. Each
account gets its own whiteboard database in the browser
(`consilium-whiteboard-<user id>`), so people who share a browser don't see each
other's boards in the app. A board created before accounts existed moves to the
first account that opens its whiteboard. This separation is not encryption:
someone with access to the browser profile can still read the stored data,
which the optional passphrase encryption (Phase 7) addresses.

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

## Server, accounts and roles

The server (`apps/server`) stores planning data in PostgreSQL through Drizzle.
When `DATABASE_URL` is not set it starts an embedded PostgreSQL (PGlite) in
`apps/server/data/db`, so development and small self-hosted setups need no
separate database. Migrations in `apps/server/drizzle` run on every start;
`pnpm --filter @consilium/server db:generate` creates new ones from the schema.

Accounts:

- Passwords are hashed with Argon2id. Sign-in failures always answer with the
  same message, and unknown emails still cost one hash, so the answer does not
  reveal which emails exist.
- A session is a random 256-bit token in an `HttpOnly`, `SameSite=Strict`
  cookie (`Secure` in production). The database only stores its SHA-256 hash,
  so a database leak does not leak usable sessions. Signing out deletes it.
- The first account on a server becomes its **admin**. Further sign-ups can be
  turned off with `ALLOW_SIGNUP=false`.

System roles decide what someone may do on the whole server:

| Role            | May                                      |
| --------------- | ---------------------------------------- |
| Admin           | Manage users and roles, create projects  |
| Project creator | Create projects                          |
| Member          | Work in projects they have been added to |

There is always at least one admin.

## Projects

Inside a project every member has a project role:

| Role   | May                                                         |
| ------ | ----------------------------------------------------------- |
| Owner  | Everything below, plus manage members, rename and delete it |
| Editor | Create, edit and delete folders and tasks                   |
| Viewer | Read the project                                            |

The creator becomes the first owner, and a project always keeps at least one
owner. Every project route checks membership first; people who aren't members
get `404`, so they can't tell that a project exists. Owners add people by the
email of their existing account. Tasks can only be assigned to members, and
assignments are removed when someone leaves. Deleting a folder deletes its
subfolders; their tasks stay in the project as "Unsorted".

Server settings (environment variables):

| Variable            | Default                          | Meaning                                                                   |
| ------------------- | -------------------------------- | ------------------------------------------------------------------------- |
| `PORT`, `HOST`      | `3000`, `127.0.0.1`              | Where the API listens                                                     |
| `DATABASE_URL`      | unset (embedded PostgreSQL)      | PostgreSQL connection string                                              |
| `DATA_DIR`          | `./data/db`                      | Folder of the embedded database                                           |
| `ALLOW_SIGNUP`      | `true`                           | Whether new people may create accounts                                    |
| `SESSION_DAYS`      | `30`                             | How long a sign-in lasts                                                  |
| `SECURE_COOKIES`    | `true` in production             | Send the session cookie over HTTPS only                                   |
| `TRUST_PROXY`       | unset                            | Set to `1` behind a reverse proxy such as Caddy                           |
| `LOG_REQUESTS`      | `true`                           | Request logging                                                           |
| `SMTP_URL`          | unset                            | SMTP server for emails, e.g. `smtps://user:pass@mail.example.com`         |
| `MAIL_FROM`         | `Consilium <no-reply@localhost>` | Sender of emails                                                          |
| `PUBLIC_URL`        | `http://localhost:5173`          | Address of the web app, used for links in emails                          |
| `MAX_ATTACHMENT_MB` | `10`                             | Largest file that can be attached to a task                               |
| `LOG_MAIL`          | `true` outside production        | Without `SMTP_URL`, print emails to the server console instead of sending |

## Notifications

The server creates a notification when someone

- adds you to a project (`addedToProject`),
- assigns you to a task (`taskAssigned`), or
- changes the title, status, due date, description or folder of a task you are
  assigned to (`taskUpdated`).

Nobody is notified about their own actions. Open browser tabs receive new
notifications instantly over server-sent events (`/api/notifications/stream`),
which work through ordinary HTTPS proxies and use the normal session cookie. The
delivery hub lives in memory, so it serves a single server process; running
several would need a shared channel such as PostgreSQL `LISTEN/NOTIFY`.

## Email and account settings

Email is optional. With `SMTP_URL` set the server sends:

- an email when someone adds you to a project or assigns you a task (task
  updates stay in-app only, to keep inboxes quiet), with a link that opens the
  task directly (`#project=<id>&task=<id>`);
- password reset links.

Everyone can turn the notification emails off under **Account settings**
(click your name in the sidebar), where you can also change your display name
and password. Changing the password signs out all other sessions.

Password reset: "Forgot your password?" only appears when email is enabled. The
server always answers the same way, whether the account exists or not. The link
carries a random token in the URL fragment (`#reset=<token>`), so it never
reaches server logs or proxies. Only its hash is stored; it is valid for 60
minutes and only once. A successful reset signs out every session of the
account.

Without `SMTP_URL`, development servers print emails to the console (see
`LOG_MAIL`); production servers then simply have no email features.

## From the whiteboard to a task

Notes, selected text and files on the private whiteboard can be saved as tasks:

- select text in a note and click **Save as task** above it,
- use the task button in the title bar of a note or file card, or
- select several cards and use **Save selection as one task**: notes become the
  description, files are attached.

Nothing leaves the browser until the dialog is confirmed. The dialog only offers
projects where you are an owner or editor and says what will be copied, to which
project and how many members will see it. The whiteboard itself stays unchanged.

## Task files

Files attached to tasks are stored in the database (`attachments`), so a database
backup holds everything. Uploads send the raw file with its name and type in
headers; names are stripped of paths and control characters, and at most 20 files
of `MAX_ATTACHMENT_MB` each are allowed per task. Downloads always come with
`Content-Disposition: attachment`, `nosniff` and a sandboxing CSP; only PNG, JPEG,
GIF, WebP and AVIF keep their type (for previews), everything else is sent as
`application/octet-stream`. Members can download, editors can add and remove.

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
| Database      | PostgreSQL + Drizzle      | Reliable relational store; PGlite when none is set up   |
| Realtime      | Server-sent events        | Instant notifications, simple and proxy-friendly        |
| Validation    | Zod                       | One schema for client and server                        |
| Deployment    | Docker Compose + Caddy    | Simple self-hosting with automatic HTTPS                |
| Tests         | Vitest, later Playwright  | Unit tests now, browser tests once there is UI to drive |
