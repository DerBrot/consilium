import type { FastifyReply, FastifyRequest } from "fastify";
import { and, eq } from "drizzle-orm";
import { hasProjectRole, Id, type ProjectRole } from "@consilium/shared";
import type { Db } from "../db/index.js";
import { projectMembers } from "../db/schema.js";

export type Params = {
  id: string;
  userId?: string;
  folderId?: string;
  taskId?: string;
  attachmentId?: string;
};

/**
 * Returns a check for membership and role. It sends the error and returns null when access is
 * denied. Non-members get 404, so they can't tell that a project exists.
 */
export function projectAccess(db: Db) {
  return async function access(
    request: FastifyRequest<{ Params: Params }>,
    reply: FastifyReply,
    needed: ProjectRole,
  ): Promise<{ projectId: string; role: ProjectRole } | null> {
    const user = request.user;
    if (!user) {
      await reply.code(401).send({ error: "Not signed in" });
      return null;
    }
    const p = request.params;
    const projectId = p.id;
    const ids = [projectId, p.userId, p.folderId, p.taskId, p.attachmentId];
    if (ids.some((id) => id !== undefined && !Id.safeParse(id).success)) {
      await reply.code(404).send({ error: "Project not found" });
      return null;
    }
    const [member] = await db
      .select({ role: projectMembers.role })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, user.id)));
    if (!member) {
      await reply.code(404).send({ error: "Project not found" });
      return null;
    }
    if (!hasProjectRole(member.role, needed)) {
      await reply.code(403).send({
        error:
          needed === "owner"
            ? "Only project owners can do this"
            : "Viewers can't change this project",
      });
      return null;
    }
    return { projectId, role: member.role };
  };
}
