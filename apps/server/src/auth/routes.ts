import type { FastifyInstance, FastifyReply } from "fastify";
import { count, eq } from "drizzle-orm";
import { LoginRequest, RegisterRequest } from "@consilium/shared";
import type { Config } from "../config.js";
import type { Db } from "../db/index.js";
import { users } from "../db/schema.js";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "./passwords.js";
import { SESSION_COOKIE, createSession, deleteSession, toPublicUser } from "./sessions.js";

/** Strict limit for endpoints that check passwords, per client IP. */
const authRateLimit = { rateLimit: { max: 10, timeWindow: "1 minute" } };

export async function authRoutes(app: FastifyInstance, opts: { db: Db; config: Config }) {
  const { db, config } = opts;

  const setSessionCookie = (reply: FastifyReply, token: string) =>
    reply.setCookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "strict",
      secure: config.secureCookies,
      path: "/",
      maxAge: config.sessionDays * 24 * 60 * 60,
    });

  app.get("/api/auth/me", async (request) => ({
    user: request.user ? toPublicUser(request.user) : null,
  }));

  app.get("/api/auth/status", async () => {
    const [row] = await db.select({ n: count() }).from(users);
    const hasUsers = (row?.n ?? 0) > 0;
    return { signupOpen: config.allowSignup || !hasUsers, firstUser: !hasUsers };
  });

  app.post("/api/auth/register", { config: authRateLimit }, async (request, reply) => {
    const parsed = RegisterRequest.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid input", issues: parsed.error.issues });
    }
    const { email, displayName, password } = parsed.data;
    const passwordHash = await hashPassword(password);

    const result = await db.transaction(async (tx) => {
      const [row] = await tx.select({ n: count() }).from(users);
      const first = (row?.n ?? 0) === 0;
      if (!first && !config.allowSignup) return { error: "closed" as const };
      const existing = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
      if (existing.length > 0) return { error: "taken" as const };
      // The first account administers the instance.
      const [user] = await tx
        .insert(users)
        .values({ email, displayName, passwordHash, systemRole: first ? "admin" : "member" })
        .returning();
      return { user: user! };
    });

    if ("error" in result) {
      return result.error === "closed"
        ? reply.code(403).send({ error: "Sign-up is closed on this server" })
        : reply.code(409).send({ error: "An account with this email already exists" });
    }
    setSessionCookie(reply, await createSession(db, result.user.id, config.sessionDays));
    return reply.code(201).send({ user: toPublicUser(result.user) });
  });

  app.post("/api/auth/login", { config: authRateLimit }, async (request, reply) => {
    const parsed = LoginRequest.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "Invalid input" });
    const { email, password } = parsed.data;

    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const valid = user ? await verifyPassword(user.passwordHash, password) : false;
    if (!user) await verifyAgainstDummy(password);
    if (!user || !valid) {
      return reply.code(401).send({ error: "Email or password is incorrect" });
    }
    setSessionCookie(reply, await createSession(db, user.id, config.sessionDays));
    return { user: toPublicUser(user) };
  });

  app.post("/api/auth/logout", async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE];
    if (token) await deleteSession(db, token);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  });
}
