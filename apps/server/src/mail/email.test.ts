import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { testConfig } from "../config.js";
import { openDatabase, type Database } from "../db/index.js";
import { MemoryMailer } from "./mailer.js";

const H = { "x-consilium-request": "1" };
const PASSWORD = "correct horse battery";

let app: FastifyInstance;
let database: Database;
let mailer: MemoryMailer;

beforeEach(async () => {
  const config = testConfig();
  database = await openDatabase(config);
  mailer = new MemoryMailer();
  app = await buildApp({ config, db: database.db, mailer });
});
afterEach(async () => {
  await app.close();
  await database.close();
});

const cookieOf = (r: { cookies: { name: string; value: string }[] }) => {
  const c = r.cookies.find((c) => c.name === "consilium_session");
  return c ? `consilium_session=${c.value}` : "";
};

async function signUp(email: string, displayName: string) {
  const r = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    headers: H,
    payload: { email, displayName, password: PASSWORD },
  });
  return { id: r.json().user.id as string, cookie: cookieOf(r) };
}

const post = (url: string, payload: object, cookie = "") =>
  app.inject({ method: "POST", url, headers: { ...H, cookie }, payload });

const tokenFrom = (text: string) => /#reset=([\w-]+)/.exec(text)![1]!;
const flush = () => new Promise((r) => setTimeout(r, 20));

describe("password reset", () => {
  it("sends a one-time link and signs out old sessions", async () => {
    const ada = await signUp("ada@example.com", "Ada");
    expect((await app.inject({ method: "GET", url: "/api/auth/status" })).json().mailEnabled).toBe(
      true,
    );

    const unknown = await post("/api/auth/forgot", { email: "nobody@example.com" });
    const known = await post("/api/auth/forgot", { email: "ADA@example.com" });
    expect(unknown.statusCode).toBe(200);
    expect(known.json()).toEqual(unknown.json());
    await flush();
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]!.to).toBe("ada@example.com");
    const token = tokenFrom(mailer.sent[0]!.text);

    expect((await post("/api/auth/reset", { token, password: "short" })).statusCode).toBe(400);
    const reset = await post("/api/auth/reset", { token, password: "a brand new password" });
    expect(reset.statusCode).toBe(200);
    expect(reset.json().user.email).toBe("ada@example.com");

    // The old session is gone, the link is used up, and the new password works.
    const me = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { cookie: ada.cookie },
    });
    expect(me.json().user).toBeNull();
    expect(
      (await post("/api/auth/reset", { token, password: "another new password" })).statusCode,
    ).toBe(400);
    const login = await post("/api/auth/login", {
      email: "ada@example.com",
      password: "a brand new password",
    });
    expect(login.statusCode).toBe(200);
  });

  it("rejects made-up tokens", async () => {
    await signUp("ada@example.com", "Ada");
    const r = await post("/api/auth/reset", {
      token: "x".repeat(43),
      password: "a brand new password",
    });
    expect(r.statusCode).toBe(400);
  });

  it("is unavailable without a way to send email", async () => {
    await app.close();
    await database.close();
    const config = testConfig();
    database = await openDatabase(config);
    app = await buildApp({ config, db: database.db });
    expect((await post("/api/auth/forgot", { email: "a@example.com" })).statusCode).toBe(503);
  });
});

describe("account settings", () => {
  it("changes the password and keeps only the current session", async () => {
    const ada = await signUp("ada@example.com", "Ada");
    const other = cookieOf(
      await post("/api/auth/login", { email: "ada@example.com", password: PASSWORD }),
    );

    const wrong = await post(
      "/api/auth/password",
      { currentPassword: "nope", newPassword: "a brand new password" },
      ada.cookie,
    );
    expect(wrong.statusCode).toBe(403);
    const ok = await post(
      "/api/auth/password",
      { currentPassword: PASSWORD, newPassword: "a brand new password" },
      ada.cookie,
    );
    expect(ok.statusCode).toBe(200);

    const meHere = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { cookie: ada.cookie },
    });
    const meThere = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { cookie: other },
    });
    expect(meHere.json().user).not.toBeNull();
    expect(meThere.json().user).toBeNull();
  });

  it("updates the name and the email preference", async () => {
    const ada = await signUp("ada@example.com", "Ada");
    const r = await app.inject({
      method: "PATCH",
      url: "/api/auth/me",
      headers: { ...H, cookie: ada.cookie },
      payload: { displayName: "Ada L.", emailNotifications: false },
    });
    expect(r.json().user).toMatchObject({ displayName: "Ada L.", emailNotifications: false });
  });
});

describe("notification email", () => {
  it("emails assignments and invitations, respecting the preference", async () => {
    const ada = await signUp("ada@example.com", "Ada");
    const bob = await signUp("bob@example.com", "Bob");
    const project = (await post("/api/projects", { name: "Website" }, ada.cookie)).json().project
      .id;
    await post(
      `/api/projects/${project}/members`,
      { email: "bob@example.com", role: "editor" },
      ada.cookie,
    );
    const task = (
      await post(
        `/api/projects/${project}/tasks`,
        { title: "Draft <logo>", assigneeIds: [bob.id] },
        ada.cookie,
      )
    ).json().task;
    await flush();

    expect(mailer.sent.map((m) => m.subject)).toEqual([
      "You were added to Website",
      "New task: Draft <logo>",
    ]);
    expect(mailer.sent[1]!.text).toContain(`#project=${project}&task=${task.id}`);
    expect(mailer.sent[1]!.html).toContain("Draft &#60;logo&#62;");
    expect(mailer.sent[1]!.html).not.toContain("<logo>");

    // Updates only notify in the app; switching email off stops the rest.
    await app.inject({
      method: "PATCH",
      url: `/api/projects/${project}/tasks/${task.id}`,
      headers: { ...H, cookie: ada.cookie },
      payload: { status: "done" },
    });
    await app.inject({
      method: "PATCH",
      url: "/api/auth/me",
      headers: { ...H, cookie: bob.cookie },
      payload: { emailNotifications: false },
    });
    await post(
      `/api/projects/${project}/tasks`,
      { title: "Second", assigneeIds: [bob.id] },
      ada.cookie,
    );
    await flush();
    expect(mailer.sent).toHaveLength(2);
  });
});
