import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { testConfig } from "../config.js";
import { openDatabase, type Database } from "../db/index.js";
import { cleanFileName, MAX_ATTACHMENTS_PER_TASK } from "./routes.js";

let app: FastifyInstance;
let database: Database;

beforeEach(async () => {
  const config = testConfig({ maxAttachmentBytes: 1000 });
  database = await openDatabase(config);
  app = await buildApp({ config, db: database.db });
});
afterEach(async () => {
  await app.close();
  await database.close();
});

async function signUp(email: string) {
  const r = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    headers: { "x-consilium-request": "1" },
    payload: { email, displayName: email.split("@")[0], password: "correct horse battery" },
  });
  const c = r.cookies.find((c) => c.name === "consilium_session")!;
  const cookie = `consilium_session=${c.value}`;
  const headers = { cookie, "x-consilium-request": "1" };
  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async json(method: string, url: string, payload?: object): Promise<any> {
      const res = await app.inject({
        method: method as "GET",
        url,
        headers,
        ...(payload ? { payload } : {}),
      });
      return { status: res.statusCode, body: res.json() };
    },
    upload(url: string, data: Buffer, name: string, type = "text/plain") {
      return app.inject({
        method: "POST",
        url,
        headers: {
          ...headers,
          "content-type": "application/octet-stream",
          "x-file-name": encodeURIComponent(name),
          "x-file-type": type,
        },
        payload: data,
      });
    },
    get(url: string) {
      return app.inject({ method: "GET", url, headers: { cookie } });
    },
  };
}

async function setup() {
  const ada = await signUp("ada@example.com");
  const bob = await signUp("bob@example.com");
  const cy = await signUp("cy@example.com");
  const project = (await ada.json("POST", "/api/projects", { name: "Site" })).body.project.id;
  await ada.json("POST", `/api/projects/${project}/members`, {
    email: "bob@example.com",
    role: "viewer",
  });
  const task = (await ada.json("POST", `/api/projects/${project}/tasks`, { title: "T" })).body.task
    .id;
  return { ada, bob, cy, url: `/api/projects/${project}/tasks/${task}/attachments` };
}

describe("attachments", () => {
  it("uploads, lists, downloads and deletes files", async () => {
    const { ada, bob, url } = await setup();
    const up = await ada.upload(url, Buffer.from("hello"), "notes/../Plan ü.txt");
    expect(up.statusCode).toBe(201);
    const attachment = up.json().attachment;
    expect(attachment).toMatchObject({
      fileName: "Plan ü.txt",
      mimeType: "text/plain",
      sizeBytes: 5,
    });

    const list = await bob.json("GET", url);
    expect(list.body.attachments).toHaveLength(1);

    const down = await bob.get(`${url}/${attachment.id}`);
    expect(down.statusCode).toBe(200);
    expect(down.body).toBe("hello");
    // Never rendered by the browser: opaque type, download, sandboxed.
    expect(down.headers["content-type"]).toBe("application/octet-stream");
    expect(down.headers["content-disposition"]).toContain("attachment;");
    expect(down.headers["content-disposition"]).toContain("Plan%20%C3%BC.txt");
    expect(down.headers["content-security-policy"]).toContain("sandbox");
    expect(down.headers["x-content-type-options"]).toBe("nosniff");

    expect((await bob.json("DELETE", `${url}/${attachment.id}`)).status).toBe(403);
    expect((await ada.json("DELETE", `${url}/${attachment.id}`)).status).toBe(200);
    expect((await bob.get(`${url}/${attachment.id}`)).statusCode).toBe(404);
  });

  it("keeps images as images and rejects bad uploads", async () => {
    const { ada, bob, url } = await setup();
    const png = await ada.upload(url, Buffer.from([137, 80, 78, 71]), "a.png", "image/png");
    const down = await ada.get(`${url}/${png.json().attachment.id}`);
    expect(down.headers["content-type"]).toBe("image/png");

    const html = await ada.upload(url, Buffer.from("<b>"), "x.html", "text/html; charset=x");
    expect(html.json().attachment.mimeType).toBe("application/octet-stream");

    expect((await ada.upload(url, Buffer.alloc(1001), "big.bin")).statusCode).toBe(413);
    expect((await ada.upload(url, Buffer.alloc(0), "empty.txt")).statusCode).toBe(400);
    expect((await ada.upload(url, Buffer.from("x"), "")).statusCode).toBe(400);
    expect((await bob.upload(url, Buffer.from("x"), "viewer.txt")).statusCode).toBe(403);
  });

  it("limits the number of files per task", async () => {
    const { ada, url } = await setup();
    for (let i = 0; i < MAX_ATTACHMENTS_PER_TASK; i++) {
      expect((await ada.upload(url, Buffer.from("x"), `${i}.txt`)).statusCode).toBe(201);
    }
    expect((await ada.upload(url, Buffer.from("x"), "one-more.txt")).statusCode).toBe(400);
  });

  it("hides files from people outside the project", async () => {
    const { ada, cy, url } = await setup();
    const id = (await ada.upload(url, Buffer.from("secret"), "s.txt")).json().attachment.id;
    expect((await cy.get(`${url}/${id}`)).statusCode).toBe(404);
    expect((await cy.json("GET", url)).status).toBe(404);
    expect((await cy.upload(url, Buffer.from("x"), "x.txt")).statusCode).toBe(404);
    expect((await app.inject({ method: "GET", url: `${url}/${id}` })).statusCode).toBe(401);
  });

  it("still only accepts JSON on other routes", async () => {
    const r = await app.inject({
      method: "POST",
      url: "/api/projects",
      headers: { "x-consilium-request": "1", "content-type": "application/octet-stream" },
      payload: Buffer.from("{}"),
    });
    expect(r.statusCode).toBe(415);
  });
});

describe("cleanFileName", () => {
  it("drops paths and control characters", () => {
    expect(cleanFileName(encodeURIComponent("C:\\Users\\x\\a.pdf"))).toBe("a.pdf");
    expect(cleanFileName(encodeURIComponent("a\nb.txt"))).toBe("ab.txt");
    expect(cleanFileName("%E0%A4%A")).toBeNull();
    expect(cleanFileName("..")).toBeNull();
    expect(cleanFileName(undefined)).toBeNull();
  });
});
