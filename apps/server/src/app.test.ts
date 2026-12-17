import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { testConfig, type Config } from "./config.js";
import { openDatabase, type Database } from "./db/index.js";

const HEADERS = { "x-consilium-request": "1" };
const PASSWORD = "correct horse battery";

let open: { app: FastifyInstance; database: Database }[] = [];

async function setup(overrides: Partial<Config> = {}) {
  const config = testConfig(overrides);
  const database = await openDatabase(config);
  const app = await buildApp({ config, db: database.db });
  open.push({ app, database });
  return app;
}

afterEach(async () => {
  for (const { app, database } of open) {
    await app.close();
    await database.close();
  }
  open = [];
});

function cookieFrom(response: { cookies: { name: string; value: string }[] }) {
  const c = response.cookies.find((c) => c.name === "consilium_session");
  return c ? `consilium_session=${c.value}` : "";
}

async function register(app: FastifyInstance, email: string, displayName = "Someone") {
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    headers: HEADERS,
    payload: { email, displayName, password: PASSWORD },
  });
  return { response, cookie: cookieFrom(response), user: response.json().user };
}

describe("server basics", () => {
  it("reports health and 404s unknown routes", async () => {
    const app = await setup();
    const health = await app.inject({ method: "GET", url: "/api/health" });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: "ok" });
    expect((await app.inject({ method: "GET", url: "/api/nope" })).statusCode).toBe(404);
  });
});

describe("accounts", () => {
  it("makes the first account an admin and later ones members", async () => {
    const app = await setup();
    const status = await app.inject({ method: "GET", url: "/api/auth/status" });
    expect(status.json()).toEqual({ signupOpen: true, firstUser: true, mailEnabled: false });

    const first = await register(app, "Admin@Example.com", "Ada");
    expect(first.response.statusCode).toBe(201);
    expect(first.user).toMatchObject({ email: "admin@example.com", systemRole: "admin" });
    expect(first.user.passwordHash).toBeUndefined();
    const raw = first.response.headers["set-cookie"];
    expect(String(raw)).toMatch(/HttpOnly/i);
    expect(String(raw)).toMatch(/SameSite=Strict/i);

    const second = await register(app, "bob@example.com", "Bob");
    expect(second.user.systemRole).toBe("member");
  });

  it("rejects duplicate emails, short passwords and bad input", async () => {
    const app = await setup();
    await register(app, "a@example.com");
    expect((await register(app, "A@example.com")).response.statusCode).toBe(409);
    const short = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      headers: HEADERS,
      payload: { email: "c@example.com", displayName: "C", password: "short" },
    });
    expect(short.statusCode).toBe(400);
  });

  it("signs in, reports the user and signs out", async () => {
    const app = await setup();
    await register(app, "a@example.com", "Ada");

    const wrong = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: HEADERS,
      payload: { email: "a@example.com", password: "wrong password" },
    });
    expect(wrong.statusCode).toBe(401);
    const unknown = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: HEADERS,
      payload: { email: "nobody@example.com", password: PASSWORD },
    });
    expect(unknown.statusCode).toBe(401);
    expect(unknown.json()).toEqual(wrong.json());

    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: HEADERS,
      payload: { email: "a@example.com", password: PASSWORD },
    });
    expect(login.statusCode).toBe(200);
    const cookie = cookieFrom(login);

    const me = await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } });
    expect(me.json().user.displayName).toBe("Ada");

    await app.inject({ method: "POST", url: "/api/auth/logout", headers: { ...HEADERS, cookie } });
    const after = await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } });
    expect(after.json().user).toBeNull();
  });

  it("closes sign-up after the first account when configured", async () => {
    const app = await setup({ allowSignup: false });
    expect((await register(app, "a@example.com")).response.statusCode).toBe(201);
    const status = await app.inject({ method: "GET", url: "/api/auth/status" });
    expect(status.json()).toEqual({ signupOpen: false, firstUser: false, mailEnabled: false });
    expect((await register(app, "b@example.com")).response.statusCode).toBe(403);
  });

  it("limits login attempts", async () => {
    const app = await setup();
    const codes: number[] = [];
    for (let i = 0; i < 11; i++) {
      const r = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        headers: HEADERS,
        payload: { email: "a@example.com", password: "nope nope" },
      });
      codes.push(r.statusCode);
    }
    expect(codes.slice(0, 10).every((c) => c === 401)).toBe(true);
    expect(codes[10]).toBe(429);
  });
});

describe("cross-site protection", () => {
  it("requires the request header on state-changing requests", async () => {
    const app = await setup();
    const r = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { email: "a@example.com", displayName: "A", password: PASSWORD },
    });
    expect(r.statusCode).toBe(403);
  });

  it("blocks foreign and opaque origins", async () => {
    const app = await setup();
    for (const origin of ["https://evil.example", "null"]) {
      const r = await app.inject({
        method: "POST",
        url: "/api/auth/logout",
        headers: { ...HEADERS, origin, host: "localhost:3000" },
      });
      expect(r.statusCode).toBe(403);
    }
    const same = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { ...HEADERS, origin: "http://localhost:3000", host: "localhost:3000" },
    });
    expect(same.statusCode).toBe(200);
  });
});

describe("user administration", () => {
  it("lets admins change roles and keeps at least one admin", async () => {
    const app = await setup();
    const admin = await register(app, "admin@example.com");
    const bob = await register(app, "bob@example.com");

    const forbidden = await app.inject({
      method: "GET",
      url: "/api/users",
      headers: { cookie: bob.cookie },
    });
    expect(forbidden.statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: "/api/users" })).statusCode).toBe(401);

    const list = await app.inject({
      method: "GET",
      url: "/api/users",
      headers: { cookie: admin.cookie },
    });
    expect(list.json().users).toHaveLength(2);

    const promote = await app.inject({
      method: "PATCH",
      url: `/api/users/${bob.user.id}/role`,
      headers: { ...HEADERS, cookie: admin.cookie },
      payload: { systemRole: "projectCreator" },
    });
    expect(promote.statusCode).toBe(200);
    expect(promote.json().user.systemRole).toBe("projectCreator");

    const selfByBob = await app.inject({
      method: "PATCH",
      url: `/api/users/${bob.user.id}/role`,
      headers: { ...HEADERS, cookie: bob.cookie },
      payload: { systemRole: "admin" },
    });
    expect(selfByBob.statusCode).toBe(403);

    const demoteLast = await app.inject({
      method: "PATCH",
      url: `/api/users/${admin.user.id}/role`,
      headers: { ...HEADERS, cookie: admin.cookie },
      payload: { systemRole: "member" },
    });
    expect(demoteLast.statusCode).toBe(409);

    const badRole = await app.inject({
      method: "PATCH",
      url: `/api/users/${bob.user.id}/role`,
      headers: { ...HEADERS, cookie: admin.cookie },
      payload: { systemRole: "superuser" },
    });
    expect(badRole.statusCode).toBe(400);
  });
});
