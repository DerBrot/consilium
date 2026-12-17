import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { testConfig } from "../config.js";
import { openDatabase, type Database } from "../db/index.js";

const PASSWORD = "correct horse battery";

let app: FastifyInstance;
let database: Database;

beforeEach(async () => {
  const config = testConfig();
  database = await openDatabase(config);
  app = await buildApp({ config, db: database.db });
});
afterEach(async () => {
  await app.close();
  await database.close();
});

interface Session {
  id: string;
  cookie: string;
  // Test responses are checked field by field, so a loose type keeps the tests readable.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  call(method: string, url: string, payload?: unknown): Promise<{ status: number; body: any }>;
}

async function signUp(email: string, displayName: string): Promise<Session> {
  const r = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    headers: { "x-consilium-request": "1" },
    payload: { email, displayName, password: PASSWORD },
  });
  const c = r.cookies.find((c) => c.name === "consilium_session")!;
  const cookie = `consilium_session=${c.value}`;
  return {
    id: r.json().user.id,
    cookie,
    async call(method, url, payload) {
      const res = await app.inject({
        method: method as "GET",
        url,
        headers: { cookie, "x-consilium-request": "1" },
        ...(payload === undefined ? {} : { payload: payload as object }),
      });
      return { status: res.statusCode, body: res.json() };
    },
  };
}

/** Admin "ada" (first account), plus members "bob" and "cy". */
async function team() {
  const ada = await signUp("ada@example.com", "Ada");
  const bob = await signUp("bob@example.com", "Bob");
  const cy = await signUp("cy@example.com", "Cy");
  return { ada, bob, cy };
}

async function projectOf(owner: Session, name = "Website") {
  const r = await owner.call("POST", "/api/projects", { name });
  expect(r.status).toBe(201);
  return r.body.project.id as string;
}

describe("projects", () => {
  it("only lets admins and project creators create projects", async () => {
    const { ada, bob } = await team();
    expect((await bob.call("POST", "/api/projects", { name: "Nope" })).status).toBe(403);

    const created = await ada.call("POST", "/api/projects", { name: "  Website  " });
    expect(created.status).toBe(201);
    expect(created.body.project).toMatchObject({ name: "Website", role: "owner", memberCount: 1 });

    await ada.call("PATCH", `/api/users/${bob.id}/role`, { systemRole: "projectCreator" });
    expect((await bob.call("POST", "/api/projects", { name: "Bob's" })).status).toBe(201);
    expect((await bob.call("POST", "/api/projects", { name: "" })).status).toBe(400);
  });

  it("hides projects from people who aren't members", async () => {
    const { ada, bob } = await team();
    const id = await projectOf(ada);
    expect((await bob.call("GET", "/api/projects")).body.projects).toEqual([]);
    expect((await bob.call("GET", `/api/projects/${id}`)).status).toBe(404);
    expect((await bob.call("POST", `/api/projects/${id}/tasks`, { title: "x" })).status).toBe(404);
    expect((await bob.call("GET", "/api/projects/not-a-uuid")).status).toBe(404);
    const anonymous = await app.inject({ method: "GET", url: `/api/projects/${id}` });
    expect(anonymous.statusCode).toBe(401);
  });

  it("lets owners rename and delete, but not editors", async () => {
    const { ada, bob } = await team();
    const id = await projectOf(ada);
    await ada.call("POST", `/api/projects/${id}/members`, {
      email: "bob@example.com",
      role: "editor",
    });
    expect((await bob.call("PATCH", `/api/projects/${id}`, { name: "X" })).status).toBe(403);
    expect((await bob.call("DELETE", `/api/projects/${id}`)).status).toBe(403);
    const renamed = await ada.call("PATCH", `/api/projects/${id}`, { name: "Shop" });
    expect(renamed.body.project.name).toBe("Shop");
    expect((await ada.call("DELETE", `/api/projects/${id}`)).status).toBe(200);
    expect((await ada.call("GET", `/api/projects/${id}`)).status).toBe(404);
  });
});

describe("members", () => {
  it("adds members by email and enforces their roles", async () => {
    const { ada, bob, cy } = await team();
    const id = await projectOf(ada);

    expect(
      (
        await ada.call("POST", `/api/projects/${id}/members`, {
          email: "nobody@example.com",
          role: "editor",
        })
      ).status,
    ).toBe(404);
    const added = await ada.call("POST", `/api/projects/${id}/members`, {
      email: "BOB@example.com",
      role: "editor",
    });
    expect(added.status).toBe(201);
    expect(added.body.member).toMatchObject({ displayName: "Bob", role: "editor" });
    expect(
      (
        await ada.call("POST", `/api/projects/${id}/members`, {
          email: "bob@example.com",
          role: "viewer",
        })
      ).status,
    ).toBe(409);
    await ada.call("POST", `/api/projects/${id}/members`, {
      email: "cy@example.com",
      role: "viewer",
    });

    // Editors can't manage members; viewers can read but not write.
    expect(
      (
        await bob.call("POST", `/api/projects/${id}/members`, {
          email: "x@example.com",
          role: "viewer",
        })
      ).status,
    ).toBe(403);
    expect((await cy.call("GET", `/api/projects/${id}`)).body.role).toBe("viewer");
    expect((await cy.call("POST", `/api/projects/${id}/tasks`, { title: "x" })).status).toBe(403);
    expect((await bob.call("POST", `/api/projects/${id}/tasks`, { title: "ok" })).status).toBe(201);

    const list = await bob.call("GET", "/api/projects");
    expect(list.body.projects[0]).toMatchObject({
      role: "editor",
      memberCount: 3,
      openTaskCount: 1,
    });
  });

  it("keeps at least one owner and lets members leave", async () => {
    const { ada, bob } = await team();
    const id = await projectOf(ada);
    await ada.call("POST", `/api/projects/${id}/members`, {
      email: "bob@example.com",
      role: "viewer",
    });

    expect(
      (await ada.call("PATCH", `/api/projects/${id}/members/${ada.id}`, { role: "editor" })).status,
    ).toBe(409);
    expect((await ada.call("DELETE", `/api/projects/${id}/members/${ada.id}`)).status).toBe(409);
    expect((await bob.call("DELETE", `/api/projects/${id}/members/${ada.id}`)).status).toBe(403);

    await ada.call("PATCH", `/api/projects/${id}/members/${bob.id}`, { role: "owner" });
    expect((await ada.call("DELETE", `/api/projects/${id}/members/${ada.id}`)).status).toBe(200);
    expect((await ada.call("GET", `/api/projects/${id}`)).status).toBe(404);
    expect((await bob.call("GET", `/api/projects/${id}`)).body.members).toHaveLength(1);
  });

  it("removes a former member's task assignments", async () => {
    const { ada, bob } = await team();
    const id = await projectOf(ada);
    await ada.call("POST", `/api/projects/${id}/members`, {
      email: "bob@example.com",
      role: "editor",
    });
    const task = await ada.call("POST", `/api/projects/${id}/tasks`, {
      title: "Logo",
      assigneeIds: [ada.id, bob.id],
    });
    await ada.call("DELETE", `/api/projects/${id}/members/${bob.id}`);
    const detail = await ada.call("GET", `/api/projects/${id}`);
    expect(
      detail.body.tasks.find((t: { id: string }) => t.id === task.body.task.id).assigneeIds,
    ).toEqual([ada.id]);
  });
});

describe("folders and tasks", () => {
  it("nests folders, prevents loops and keeps tasks when a folder is deleted", async () => {
    const { ada } = await team();
    const id = await projectOf(ada);
    const design = (await ada.call("POST", `/api/projects/${id}/folders`, { name: "Design" })).body
      .folder;
    const logos = (
      await ada.call("POST", `/api/projects/${id}/folders`, { name: "Logos", parentId: design.id })
    ).body.folder;
    expect(logos.parentId).toBe(design.id);

    expect(
      (await ada.call("PATCH", `/api/projects/${id}/folders/${design.id}`, { parentId: logos.id }))
        .status,
    ).toBe(400);
    expect(
      (await ada.call("PATCH", `/api/projects/${id}/folders/${design.id}`, { name: "Look & feel" }))
        .body.folder.name,
    ).toBe("Look & feel");

    const task = (
      await ada.call("POST", `/api/projects/${id}/tasks`, {
        title: "Draft logo",
        folderId: logos.id,
      })
    ).body.task;
    expect(task.folderId).toBe(logos.id);

    await ada.call("DELETE", `/api/projects/${id}/folders/${design.id}`);
    const detail = (await ada.call("GET", `/api/projects/${id}`)).body;
    expect(detail.folders).toEqual([]);
    expect(detail.tasks).toHaveLength(1);
    expect(detail.tasks[0].folderId).toBeNull();
  });

  it("rejects folders and assignees from other projects", async () => {
    const { ada, bob } = await team();
    const one = await projectOf(ada, "One");
    const two = await projectOf(ada, "Two");
    const foreign = (await ada.call("POST", `/api/projects/${two}/folders`, { name: "F" })).body
      .folder;
    expect(
      (await ada.call("POST", `/api/projects/${one}/tasks`, { title: "x", folderId: foreign.id }))
        .status,
    ).toBe(404);
    expect(
      (await ada.call("POST", `/api/projects/${one}/tasks`, { title: "x", assigneeIds: [bob.id] }))
        .status,
    ).toBe(400);
    expect(
      (await ada.call("POST", `/api/projects/${one}/folders`, { name: "x", parentId: foreign.id }))
        .status,
    ).toBe(404);
  });

  it("updates status, due date, folder and assignees", async () => {
    const { ada, bob } = await team();
    const id = await projectOf(ada);
    await ada.call("POST", `/api/projects/${id}/members`, {
      email: "bob@example.com",
      role: "editor",
    });
    const folder = (await ada.call("POST", `/api/projects/${id}/folders`, { name: "Launch" })).body
      .folder;
    const task = (await ada.call("POST", `/api/projects/${id}/tasks`, { title: "Texts" })).body
      .task;
    expect(task).toMatchObject({ status: "todo", assigneeIds: [], dueDate: null, folderId: null });

    const updated = await bob.call("PATCH", `/api/projects/${id}/tasks/${task.id}`, {
      status: "inProgress",
      dueDate: "2027-01-15",
      folderId: folder.id,
      assigneeIds: [bob.id, bob.id],
      description: "Write the About page",
    });
    expect(updated.status).toBe(200);
    expect(updated.body.task).toMatchObject({
      status: "inProgress",
      dueDate: "2027-01-15",
      folderId: folder.id,
      assigneeIds: [bob.id],
      description: "Write the About page",
    });
    expect(
      (await bob.call("PATCH", `/api/projects/${id}/tasks/${task.id}`, { dueDate: "15.01.2027" }))
        .status,
    ).toBe(400);

    expect((await bob.call("DELETE", `/api/projects/${id}/tasks/${task.id}`)).status).toBe(200);
    expect((await bob.call("DELETE", `/api/projects/${id}/tasks/${task.id}`)).status).toBe(404);
  });
});

describe("calendar", () => {
  it("lists due tasks from the user's own projects in a date range", async () => {
    const { ada, bob } = await team();
    const mine = await projectOf(ada, "Mine");
    const shared = await projectOf(ada, "Shared");
    await ada.call("POST", `/api/projects/${shared}/members`, {
      email: "bob@example.com",
      role: "viewer",
    });
    const add = (projectId: string, title: string, dueDate: string | null) =>
      ada.call("POST", `/api/projects/${projectId}/tasks`, { title, dueDate });
    await add(mine, "Private", "2027-01-10");
    await add(shared, "In range", "2027-01-12");
    await add(shared, "Too late", "2027-03-01");
    await add(shared, "No date", null);

    const range = "from=2027-01-01&to=2027-01-31";
    const forAda = await ada.call("GET", `/api/calendar?${range}`);
    expect(forAda.body.tasks.map((t: { title: string }) => t.title)).toEqual([
      "Private",
      "In range",
    ]);

    const forBob = await bob.call("GET", `/api/calendar?${range}`);
    expect(forBob.body.tasks).toHaveLength(1);
    expect(forBob.body.tasks[0]).toMatchObject({
      title: "In range",
      projectName: "Shared",
      role: "viewer",
    });

    expect((await ada.call("GET", "/api/calendar?from=2027-01-01&to=2027-12-31")).status).toBe(400);
    expect((await ada.call("GET", "/api/calendar?from=2027-02-01&to=2027-01-01")).status).toBe(400);
    expect((await app.inject({ method: "GET", url: `/api/calendar?${range}` })).statusCode).toBe(
      401,
    );
  });
});
