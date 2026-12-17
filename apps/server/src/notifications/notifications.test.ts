import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import type { NotificationView } from "@consilium/shared";
import { buildApp } from "../app.js";
import { testConfig } from "../config.js";
import { openDatabase, type Database } from "../db/index.js";
import { NotificationHub } from "./hub.js";

let app: FastifyInstance;
let database: Database;
let hub: NotificationHub;

beforeEach(async () => {
  const config = testConfig();
  database = await openDatabase(config);
  hub = new NotificationHub();
  app = await buildApp({ config, db: database.db, hub });
});
afterEach(async () => {
  await app.close();
  await database.close();
});

interface Session {
  id: string;
  cookie: string;
  call<T = unknown>(
    method: string,
    url: string,
    payload?: unknown,
  ): Promise<{ status: number; body: T }>;
}

async function signUp(email: string, displayName: string): Promise<Session> {
  const r = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    headers: { "x-consilium-request": "1" },
    payload: { email, displayName, password: "correct horse battery" },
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

type List = { notifications: NotificationView[]; unread: number };

async function setup() {
  const ada = await signUp("ada@example.com", "Ada");
  const bob = await signUp("bob@example.com", "Bob");
  const project = await ada.call<{ project: { id: string } }>("POST", "/api/projects", {
    name: "Website",
  });
  return { ada, bob, projectId: project.body.project.id };
}

describe("notifications", () => {
  it("tells people they were added to a project and assigned to a task", async () => {
    const { ada, bob, projectId } = await setup();
    await ada.call("POST", `/api/projects/${projectId}/members`, {
      email: "bob@example.com",
      role: "editor",
    });
    await ada.call("POST", `/api/projects/${projectId}/tasks`, {
      title: "Draft logo",
      assigneeIds: [ada.id, bob.id],
    });

    const forBob = await bob.call<List>("GET", "/api/notifications");
    expect(forBob.body.unread).toBe(2);
    expect(forBob.body.notifications.map((n) => n.kind)).toEqual([
      "taskAssigned",
      "addedToProject",
    ]);
    expect(forBob.body.notifications[0]).toMatchObject({
      actorName: "Ada",
      projectName: "Website",
      taskTitle: "Draft logo",
    });
    // Nobody is notified about their own actions.
    expect((await ada.call<List>("GET", "/api/notifications")).body.unread).toBe(0);
  });

  it("notifies new assignees and tells existing ones what changed", async () => {
    const { ada, bob, projectId } = await setup();
    await ada.call("POST", `/api/projects/${projectId}/members`, {
      email: "bob@example.com",
      role: "editor",
    });
    await bob.call("POST", "/api/notifications/read-all");
    const task = await ada.call<{ task: { id: string } }>(
      "POST",
      `/api/projects/${projectId}/tasks`,
      {
        title: "Texts",
      },
    );
    const url = `/api/projects/${projectId}/tasks/${task.body.task.id}`;

    await ada.call("PATCH", url, { assigneeIds: [bob.id] });
    await ada.call("PATCH", url, { status: "inProgress", dueDate: "2027-01-15" });
    await ada.call("PATCH", url, { position: 3 }); // not worth a notification
    await bob.call("PATCH", url, { status: "done" }); // own change

    const list = (await bob.call<List>("GET", "/api/notifications")).body;
    expect(list.unread).toBe(2);
    expect(list.notifications[0]).toMatchObject({
      kind: "taskUpdated",
      changes: ["status", "dueDate"],
    });
    expect(list.notifications[1]!.kind).toBe("taskAssigned");
  });

  it("marks one or all notifications as read, only for their owner", async () => {
    const { ada, bob, projectId } = await setup();
    await ada.call("POST", `/api/projects/${projectId}/members`, {
      email: "bob@example.com",
      role: "editor",
    });
    await ada.call("POST", `/api/projects/${projectId}/tasks`, {
      title: "A",
      assigneeIds: [bob.id],
    });
    const [first] = (await bob.call<List>("GET", "/api/notifications")).body.notifications;

    await ada.call("POST", `/api/notifications/${first!.id}/read`); // not Ada's
    expect((await bob.call<List>("GET", "/api/notifications")).body.unread).toBe(2);
    await bob.call("POST", `/api/notifications/${first!.id}/read`);
    const after = (await bob.call<List>("GET", "/api/notifications")).body;
    expect(after.unread).toBe(1);
    expect(after.notifications[0]!.readAt).not.toBeNull();
    expect(
      (await bob.call<{ marked: number }>("POST", "/api/notifications/read-all")).body.marked,
    ).toBe(1);
    expect((await app.inject({ method: "GET", url: "/api/notifications" })).statusCode).toBe(401);
  });

  it("pushes new notifications to open streams", async () => {
    const { ada, bob, projectId } = await setup();
    const address = await app.listen({ port: 0, host: "127.0.0.1" });
    const controller = new AbortController();
    const response = await fetch(`${address}/api/notifications/stream`, {
      headers: { cookie: bob.cookie },
      signal: controller.signal,
    });
    expect(response.headers.get("content-type")).toMatch(/text\/event-stream/);
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let text = "";
    const readUntil = async (needle: string) => {
      while (!text.includes(needle)) {
        const { value, done } = await reader.read();
        if (done) throw new Error("stream ended");
        text += decoder.decode(value);
      }
    };
    await readUntil(": connected");
    expect(hub.connections(bob.id)).toBe(1);

    await ada.call("POST", `/api/projects/${projectId}/members`, {
      email: "bob@example.com",
      role: "viewer",
    });
    await readUntil("\n\n" + "event: notification");
    await readUntil("}\n\n");
    const data = JSON.parse(text.split("data: ")[1]!.split("\n")[0]!) as NotificationView;
    expect(data).toMatchObject({
      kind: "addedToProject",
      projectName: "Website",
      actorName: "Ada",
    });

    controller.abort();
    await new Promise((r) => setTimeout(r, 50));
    expect(hub.connections(bob.id)).toBe(0);
  });

  it("refuses the stream without a session", async () => {
    const r = await app.inject({ method: "GET", url: "/api/notifications/stream" });
    expect(r.statusCode).toBe(401);
  });
});
