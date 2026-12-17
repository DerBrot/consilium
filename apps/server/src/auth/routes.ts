import type { FastifyInstance, FastifyReply } from "fastify";
import { randomBytes } from "node:crypto";
import { and, count, eq, gt } from "drizzle-orm";
import {
  ChangePasswordRequest,
  ForgotPasswordRequest,
  LoginRequest,
  RegisterRequest,
  ResetPasswordRequest,
  UpdateAccountRequest,
  type ServerStatus,
} from "@consilium/shared";
import type { Config } from "../config.js";
import type { Db } from "../db/index.js";
import { passwordResets, users } from "../db/schema.js";
import type { Mailer } from "../mail/mailer.js";
import { passwordResetMail } from "../mail/templates.js";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "./passwords.js";
import {
  SESSION_COOKIE,
  createSession,
  deleteSession,
  deleteUserSessions,
  hashToken,
  toPublicUser,
} from "./sessions.js";

/** Strict limit for endpoints that check passwords, per client IP. */
const authRateLimit = { rateLimit: { max: 10, timeWindow: "1 minute" } };
/** Reset emails are rarer still, so nobody can flood an inbox. */
const resetRateLimit = { rateLimit: { max: 5, timeWindow: "15 minutes" } };
const RESET_MINUTES = 60;

export async function authRoutes(
  app: FastifyInstance,
  opts: { db: Db; config: Config; mailer: Mailer },
) {
  const { db, config, mailer } = opts;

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
    const status: ServerStatus = {
      signupOpen: config.allowSignup || !hasUsers,
      firstUser: !hasUsers,
      mailEnabled: mailer.enabled,
    };
    return status;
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

  // ---------- Account ----------

  app.patch("/api/auth/me", { preHandler: app.requireUser }, async (request, reply) => {
    const parsed = UpdateAccountRequest.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "Invalid input" });
    const [user] = await db
      .update(users)
      .set(parsed.data)
      .where(eq(users.id, request.user!.id))
      .returning();
    return { user: toPublicUser(user!) };
  });

  app.post(
    "/api/auth/password",
    { preHandler: app.requireUser, config: authRateLimit },
    async (request, reply) => {
      const parsed = ChangePasswordRequest.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "Use at least 10 characters for the new password" });
      }
      const user = request.user!;
      if (!(await verifyPassword(user.passwordHash, parsed.data.currentPassword))) {
        return reply.code(403).send({ error: "Your current password is not correct" });
      }
      await db
        .update(users)
        .set({ passwordHash: await hashPassword(parsed.data.newPassword) })
        .where(eq(users.id, user.id));
      // Sign out every other device; this one stays signed in.
      await deleteUserSessions(db, user.id, request.cookies[SESSION_COOKIE]);
      return { ok: true };
    },
  );

  // ---------- Password reset ----------

  app.post("/api/auth/forgot", { config: resetRateLimit }, async (request, reply) => {
    if (!mailer.enabled) {
      return reply.code(503).send({ error: "This server can't send email" });
    }
    const parsed = ForgotPasswordRequest.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "Enter a valid email address" });
    const [user] = await db.select().from(users).where(eq(users.email, parsed.data.email));
    if (user) {
      const token = randomBytes(32).toString("base64url");
      await db.delete(passwordResets).where(eq(passwordResets.userId, user.id));
      await db.insert(passwordResets).values({
        id: hashToken(token),
        userId: user.id,
        expiresAt: new Date(Date.now() + RESET_MINUTES * 60 * 1000),
      });
      // The token travels in the URL fragment, which browsers never send to servers.
      const url = `${config.publicUrl}/#reset=${token}`;
      // Not awaited: the answer must not reveal whether the account exists.
      mailer
        .send(passwordResetMail(user.email, user.displayName, url))
        .catch((error: unknown) => request.log.error({ error }, "Could not send reset email"));
    }
    return { ok: true };
  });

  app.post("/api/auth/reset", { config: authRateLimit }, async (request, reply) => {
    const parsed = ResetPasswordRequest.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Use at least 10 characters for your password" });
    }
    const id = hashToken(parsed.data.token);
    const [reset] = await db
      .select()
      .from(passwordResets)
      .where(and(eq(passwordResets.id, id), gt(passwordResets.expiresAt, new Date())));
    if (!reset) {
      return reply.code(400).send({ error: "This link is invalid or has expired" });
    }
    const passwordHash = await hashPassword(parsed.data.password);
    const [user] = await db.transaction(async (tx) => {
      await tx.delete(passwordResets).where(eq(passwordResets.userId, reset.userId));
      return tx.update(users).set({ passwordHash }).where(eq(users.id, reset.userId)).returning();
    });
    // Whoever knew the old password is signed out everywhere.
    await deleteUserSessions(db, reset.userId);
    setSessionCookie(reply, await createSession(db, reset.userId, config.sessionDays));
    return { user: toPublicUser(user!) };
  });
}
