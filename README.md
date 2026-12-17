# Consilium

A browser-based project planning tool with a private, blueprint-style whiteboard.

- **Planning**: projects, nested folders, tasks, assignees and notifications. Shared with your team through a server you (or your organisation) run.
- **Whiteboard**: a private canvas of notes, files and images that you can connect, group into collapsible areas, arrange and search. It is stored only in your browser.

> Status: Phase 6 done (whiteboard to task, task files). Next: Phase 7, security review and launch. See [docs/roadmap.md](docs/roadmap.md).

## Getting started

Requirements: Node.js 22+ and pnpm 10.

```sh
pnpm install
pnpm dev        # web on http://localhost:5173, API on http://127.0.0.1:3000
```

`pnpm dev` starts both the web app and the server. The server keeps its data in
an embedded database under `apps/server/data/`; no database installation is
needed. The first account you create becomes the admin. Everything, including
the whiteboard, needs a signed-in account. Emails (invitations, assignments,
password reset) need `SMTP_URL`; without it the development server prints them,
including reset links, to its console. See [docs/architecture.md](docs/architecture.md) for server
settings.

| Command          | What it does                     |
| ---------------- | -------------------------------- |
| `pnpm dev`       | Runs web app and server together |
| `pnpm test`      | Runs all unit tests              |
| `pnpm lint`      | Lints all packages               |
| `pnpm typecheck` | Type-checks all packages         |
| `pnpm build`     | Builds all packages              |
| `pnpm format`    | Formats the code base            |

## Repository layout

```
apps/web         React + Vite browser app (Planning and Whiteboard)
apps/server      Fastify API for the shared planning data
packages/shared  Data model as Zod schemas, shared by web and server
docs/            Architecture, data model, threat model, wireframes
```

## Documentation

- [Architecture](docs/architecture.md)
- [Data model](docs/data-model.md)
- [Threat model](docs/threat-model.md)
- [Roadmap](docs/roadmap.md)
- Wireframes: [Planning](docs/wireframes/planning.svg), [Whiteboard](docs/wireframes/whiteboard.svg)
