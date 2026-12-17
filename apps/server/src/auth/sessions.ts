import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt, ne } from "drizzle-orm";
import type { User } from "@consilium/shared";
import type { Db } from "../db/index.js";
import { sessions, users } from "../db/schema.js";

export const SESSION_COOKIE = "consilium_session";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export type UserRow = typeof users.$inferSelect;

export function toPublicUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    systemRole: row.systemRole,
    emailNotifications: row.emailNotifications,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Creates a session and returns the token for the cookie. Only its hash is stored. */
export async function createSession(db: Db, userId: string, days: number): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.insert(sessions).values({
    id: hashToken(token),
    userId,
    expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
  });
  return token;
}

export async function findSessionUser(db: Db, token: string): Promise<UserRow | null> {
  const rows = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.id, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return rows[0]?.user ?? null;
}

export async function deleteSession(db: Db, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
}

export async function deleteExpiredSessions(db: Db): Promise<void> {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}

/** Signs a user out everywhere, except optionally the session with `keepToken`. */
export async function deleteUserSessions(
  db: Db,
  userId: string,
  keepToken?: string,
): Promise<void> {
  await db
    .delete(sessions)
    .where(
      and(
        eq(sessions.userId, userId),
        ...(keepToken ? [ne(sessions.id, hashToken(keepToken))] : []),
      ),
    );
}
