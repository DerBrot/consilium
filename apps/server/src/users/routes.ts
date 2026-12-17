import type { FastifyInstance } from "fastify";
import { and, asc, count, eq, ne } from "drizzle-orm";
import { UpdateRoleRequest } from "@consilium/shared";
import type { Db } from "../db/index.js";
import { users } from "../db/schema.js";
import { toPublicUser } from "../auth/sessions.js";

export async function userRoutes(app: FastifyInstance, opts: { db: Db }) {
  const { db } = opts;

  app.get("/api/users", { preHandler: app.requireAdmin }, async () => {
    const rows = await db.select().from(users).orderBy(asc(users.createdAt));
    return { users: rows.map(toPublicUser) };
  });

  app.patch<{ Params: { id: string } }>(
    "/api/users/:id/role",
    { preHandler: app.requireAdmin },
    async (request, reply) => {
      const parsed = UpdateRoleRequest.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: "Invalid role" });
      const { id } = request.params;
      if (!/^[0-9a-f-]{36}$/i.test(id)) return reply.code(404).send({ error: "User not found" });

      const [target] = await db.select().from(users).where(eq(users.id, id));
      if (!target) return reply.code(404).send({ error: "User not found" });

      if (target.systemRole === "admin" && parsed.data.systemRole !== "admin") {
        const [others] = await db
          .select({ n: count() })
          .from(users)
          .where(and(eq(users.systemRole, "admin"), ne(users.id, id)));
        if ((others?.n ?? 0) === 0) {
          return reply.code(409).send({ error: "There must always be at least one admin" });
        }
      }

      const [updated] = await db
        .update(users)
        .set({ systemRole: parsed.data.systemRole })
        .where(eq(users.id, id))
        .returning();
      return { user: toPublicUser(updated!) };
    },
  );
}
