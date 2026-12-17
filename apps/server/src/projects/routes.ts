import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, asc, count, eq, gte, inArray, lte, max, ne, sql } from "drizzle-orm";
import {
  AddMemberRequest,
  CalendarQuery,
  canCreateProjects,
  CreateFolderRequest,
  CreateProjectRequest,
  CreateTaskRequest,
  hasProjectRole,
  Id,
  UpdateFolderRequest,
  UpdateMemberRequest,
  UpdateProjectRequest,
  UpdateTaskRequest,
  type Folder,
  type MemberInfo,
  type Project,
  type ProjectDetail,
  type ProjectRole,
  type ProjectSummary,
  type CalendarTask,
  type NotifiedTaskChange,
  type Task,
} from "@consilium/shared";
import type { Db } from "../db/index.js";
import { folders, projectMembers, projects, taskAssignees, tasks, users } from "../db/schema.js";
import type { Notifier } from "../notifications/service.js";

type ProjectRow = typeof projects.$inferSelect;
type FolderRow = typeof folders.$inferSelect;
type TaskRow = typeof tasks.$inferSelect;

const toProject = (p: ProjectRow): Project => ({
  id: p.id,
  name: p.name,
  description: p.description,
  createdBy: p.createdBy,
  createdAt: p.createdAt.toISOString(),
  updatedAt: p.updatedAt.toISOString(),
});

const toFolder = (f: FolderRow): Folder => ({
  id: f.id,
  projectId: f.projectId,
  parentId: f.parentId,
  name: f.name,
  position: f.position,
});

const toTask = (t: TaskRow, assigneeIds: string[]): Task => ({
  id: t.id,
  projectId: t.projectId,
  folderId: t.folderId,
  title: t.title,
  description: t.description,
  status: t.status,
  assigneeIds,
  dueDate: t.dueDate,
  position: t.position,
  createdBy: t.createdBy,
  createdAt: t.createdAt.toISOString(),
  updatedAt: t.updatedAt.toISOString(),
});

type Params = { id: string; userId?: string; folderId?: string; taskId?: string };

/**
 * Projects, members, folders and tasks. Everything is scoped by project membership: people who
 * aren't members get a 404, so they can't even tell that a project exists.
 */
export async function projectRoutes(app: FastifyInstance, opts: { db: Db; notifier: Notifier }) {
  const { db, notifier } = opts;

  const invalid = (reply: FastifyReply, error = "Invalid input") => reply.code(400).send({ error });
  const notFound = (reply: FastifyReply, what = "Project") =>
    reply.code(404).send({ error: `${what} not found` });

  /** Checks membership and role. Sends the error and returns null when access is denied. */
  async function access(
    request: FastifyRequest<{ Params: Params }>,
    reply: FastifyReply,
    needed: ProjectRole,
  ): Promise<{ projectId: string; role: ProjectRole } | null> {
    const user = request.user;
    if (!user) {
      await reply.code(401).send({ error: "Not signed in" });
      return null;
    }
    const projectId = request.params.id;
    const ids = [projectId, request.params.userId, request.params.folderId, request.params.taskId];
    if (ids.some((id) => id !== undefined && !Id.safeParse(id).success)) {
      await notFound(reply);
      return null;
    }
    const [member] = await db
      .select({ role: projectMembers.role })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, user.id)));
    if (!member) {
      await notFound(reply);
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
  }

  async function membersOf(projectId: string): Promise<MemberInfo[]> {
    const rows = await db
      .select({
        projectId: projectMembers.projectId,
        userId: projectMembers.userId,
        role: projectMembers.role,
        addedAt: projectMembers.addedAt,
        displayName: users.displayName,
        email: users.email,
      })
      .from(projectMembers)
      .innerJoin(users, eq(users.id, projectMembers.userId))
      .where(eq(projectMembers.projectId, projectId))
      .orderBy(asc(projectMembers.addedAt));
    return rows.map((r) => ({ ...r, addedAt: r.addedAt.toISOString() }));
  }

  async function assigneesOf(taskIds: string[]): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    if (taskIds.length === 0) return map;
    const rows = await db
      .select()
      .from(taskAssignees)
      .where(inArray(taskAssignees.taskId, taskIds));
    for (const r of rows) map.set(r.taskId, [...(map.get(r.taskId) ?? []), r.userId]);
    return map;
  }

  async function taskById(projectId: string, taskId: string): Promise<Task | null> {
    const [row] = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, taskId), eq(tasks.projectId, projectId)));
    if (!row) return null;
    return toTask(row, (await assigneesOf([row.id])).get(row.id) ?? []);
  }

  async function folderInProject(projectId: string, folderId: string): Promise<FolderRow | null> {
    const [row] = await db
      .select()
      .from(folders)
      .where(and(eq(folders.id, folderId), eq(folders.projectId, projectId)));
    return row ?? null;
  }

  /** Whether every id belongs to a member of the project. */
  async function allMembers(projectId: string, userIds: string[]): Promise<boolean> {
    const unique = [...new Set(userIds)];
    if (unique.length === 0) return true;
    const [row] = await db
      .select({ n: count() })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), inArray(projectMembers.userId, unique)));
    return (row?.n ?? 0) === unique.length;
  }

  async function ownerCount(projectId: string, exceptUserId: string): Promise<number> {
    const [row] = await db
      .select({ n: count() })
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.projectId, projectId),
          eq(projectMembers.role, "owner"),
          ne(projectMembers.userId, exceptUserId),
        ),
      );
    return row?.n ?? 0;
  }

  /** New assignees hear that they were assigned; existing ones hear what changed. */
  async function notifyTaskChange(before: Task, after: Task, actorId: string) {
    const added = after.assigneeIds.filter((id) => !before.assigneeIds.includes(id));
    const changes: NotifiedTaskChange[] = [];
    if (before.title !== after.title) changes.push("title");
    if (before.status !== after.status) changes.push("status");
    if (before.dueDate !== after.dueDate) changes.push("dueDate");
    if (before.description !== after.description) changes.push("description");
    if (before.folderId !== after.folderId) changes.push("folder");
    const base = { projectId: after.projectId, taskId: after.id, actorId };
    await notifier.notify([
      ...added.map((userId) => ({ ...base, userId, kind: "taskAssigned" as const })),
      ...(changes.length === 0
        ? []
        : after.assigneeIds
            .filter((id) => !added.includes(id))
            .map((userId) => ({ ...base, userId, kind: "taskUpdated" as const, changes }))),
    ]);
  }

  // ---------- Projects ----------

  app.get("/api/projects", { preHandler: app.requireUser }, async (request) => {
    const rows = await db
      .select({ project: projects, role: projectMembers.role })
      .from(projectMembers)
      .innerJoin(projects, eq(projects.id, projectMembers.projectId))
      .where(eq(projectMembers.userId, request.user!.id))
      .orderBy(asc(projects.name));
    const ids = rows.map((r) => r.project.id);
    const memberCounts = new Map<string, number>();
    const openCounts = new Map<string, number>();
    if (ids.length > 0) {
      for (const r of await db
        .select({ id: projectMembers.projectId, n: count() })
        .from(projectMembers)
        .where(inArray(projectMembers.projectId, ids))
        .groupBy(projectMembers.projectId))
        memberCounts.set(r.id, r.n);
      for (const r of await db
        .select({ id: tasks.projectId, n: count() })
        .from(tasks)
        .where(and(inArray(tasks.projectId, ids), ne(tasks.status, "done")))
        .groupBy(tasks.projectId))
        openCounts.set(r.id, r.n);
    }
    const list: ProjectSummary[] = rows.map((r) => ({
      ...toProject(r.project),
      role: r.role,
      memberCount: memberCounts.get(r.project.id) ?? 0,
      openTaskCount: openCounts.get(r.project.id) ?? 0,
    }));
    return { projects: list };
  });

  app.post("/api/projects", { preHandler: app.requireUser }, async (request, reply) => {
    const user = request.user!;
    if (!canCreateProjects(user.systemRole)) {
      return reply.code(403).send({ error: "You don't have the right to create projects" });
    }
    const parsed = CreateProjectRequest.safeParse(request.body);
    if (!parsed.success) return invalid(reply);
    const project = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(projects)
        .values({ ...parsed.data, createdBy: user.id })
        .returning();
      await tx
        .insert(projectMembers)
        .values({ projectId: row!.id, userId: user.id, role: "owner" });
      return row!;
    });
    const summary: ProjectSummary = {
      ...toProject(project),
      role: "owner",
      memberCount: 1,
      openTaskCount: 0,
    };
    return reply.code(201).send({ project: summary });
  });

  app.get<{ Params: Params }>("/api/projects/:id", async (request, reply) => {
    const ok = await access(request, reply, "viewer");
    if (!ok) return reply;
    const [project] = await db.select().from(projects).where(eq(projects.id, ok.projectId));
    const folderRows = await db
      .select()
      .from(folders)
      .where(eq(folders.projectId, ok.projectId))
      .orderBy(asc(folders.position), asc(folders.createdAt));
    const taskRows = await db
      .select()
      .from(tasks)
      .where(eq(tasks.projectId, ok.projectId))
      .orderBy(asc(tasks.position), asc(tasks.createdAt));
    const assignees = await assigneesOf(taskRows.map((t) => t.id));
    const detail: ProjectDetail = {
      project: toProject(project!),
      role: ok.role,
      members: await membersOf(ok.projectId),
      folders: folderRows.map(toFolder),
      tasks: taskRows.map((t) => toTask(t, assignees.get(t.id) ?? [])),
    };
    return detail;
  });

  app.patch<{ Params: Params }>("/api/projects/:id", async (request, reply) => {
    const ok = await access(request, reply, "owner");
    if (!ok) return reply;
    const parsed = UpdateProjectRequest.safeParse(request.body);
    if (!parsed.success) return invalid(reply);
    const [row] = await db
      .update(projects)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(projects.id, ok.projectId))
      .returning();
    return { project: toProject(row!) };
  });

  app.delete<{ Params: Params }>("/api/projects/:id", async (request, reply) => {
    const ok = await access(request, reply, "owner");
    if (!ok) return reply;
    await db.delete(projects).where(eq(projects.id, ok.projectId));
    return { ok: true };
  });

  // ---------- Calendar ----------

  /** Tasks with a due date in a range, from every project the user is a member of. */
  app.get("/api/calendar", { preHandler: app.requireUser }, async (request, reply) => {
    const parsed = CalendarQuery.safeParse(request.query);
    if (!parsed.success) return invalid(reply, "Give a date range of at most 62 days");
    const { from, to } = parsed.data;
    const rows = await db
      .select({ task: tasks, projectName: projects.name, role: projectMembers.role })
      .from(tasks)
      .innerJoin(projects, eq(projects.id, tasks.projectId))
      .innerJoin(
        projectMembers,
        and(
          eq(projectMembers.projectId, tasks.projectId),
          eq(projectMembers.userId, request.user!.id),
        ),
      )
      .where(and(gte(tasks.dueDate, from), lte(tasks.dueDate, to)))
      .orderBy(asc(tasks.dueDate), asc(tasks.position));
    const assignees = await assigneesOf(rows.map((r) => r.task.id));
    const list: CalendarTask[] = rows.map((r) => ({
      ...toTask(r.task, assignees.get(r.task.id) ?? []),
      projectName: r.projectName,
      role: r.role,
    }));
    return { tasks: list };
  });

  // ---------- Members ----------

  app.post<{ Params: Params }>("/api/projects/:id/members", async (request, reply) => {
    const ok = await access(request, reply, "owner");
    if (!ok) return reply;
    const parsed = AddMemberRequest.safeParse(request.body);
    if (!parsed.success) return invalid(reply, "Enter a valid email address");
    const [user] = await db.select().from(users).where(eq(users.email, parsed.data.email));
    if (!user) {
      return reply.code(404).send({ error: "There is no account with this email yet" });
    }
    const inserted = await db
      .insert(projectMembers)
      .values({ projectId: ok.projectId, userId: user.id, role: parsed.data.role })
      .onConflictDoNothing()
      .returning();
    if (inserted.length === 0) {
      return reply.code(409).send({ error: "This person is already a member" });
    }
    const member = (await membersOf(ok.projectId)).find((m) => m.userId === user.id)!;
    await notifier.notify([
      {
        userId: user.id,
        kind: "addedToProject",
        projectId: ok.projectId,
        actorId: request.user!.id,
      },
    ]);
    return reply.code(201).send({ member });
  });

  app.patch<{ Params: Params }>("/api/projects/:id/members/:userId", async (request, reply) => {
    const ok = await access(request, reply, "owner");
    if (!ok) return reply;
    const parsed = UpdateMemberRequest.safeParse(request.body);
    if (!parsed.success) return invalid(reply, "Invalid role");
    const userId = request.params.userId!;
    if (parsed.data.role !== "owner" && (await ownerCount(ok.projectId, userId)) === 0) {
      return reply.code(409).send({ error: "A project needs at least one owner" });
    }
    const updated = await db
      .update(projectMembers)
      .set({ role: parsed.data.role })
      .where(and(eq(projectMembers.projectId, ok.projectId), eq(projectMembers.userId, userId)))
      .returning();
    if (updated.length === 0) return notFound(reply, "Member");
    return { member: (await membersOf(ok.projectId)).find((m) => m.userId === userId)! };
  });

  app.delete<{ Params: Params }>("/api/projects/:id/members/:userId", async (request, reply) => {
    const userId = request.params.userId!;
    // Anyone may leave a project; removing someone else needs an owner.
    const leaving = request.user?.id === userId;
    const ok = await access(request, reply, leaving ? "viewer" : "owner");
    if (!ok) return reply;
    if ((await ownerCount(ok.projectId, userId)) === 0) {
      return reply.code(409).send({ error: "A project needs at least one owner" });
    }
    const removed = await db.transaction(async (tx) => {
      const rows = await tx
        .delete(projectMembers)
        .where(and(eq(projectMembers.projectId, ok.projectId), eq(projectMembers.userId, userId)))
        .returning();
      // Former members can't stay assigned to the project's tasks.
      await tx
        .delete(taskAssignees)
        .where(
          and(
            eq(taskAssignees.userId, userId),
            inArray(
              taskAssignees.taskId,
              tx.select({ id: tasks.id }).from(tasks).where(eq(tasks.projectId, ok.projectId)),
            ),
          ),
        );
      return rows.length;
    });
    if (removed === 0) return notFound(reply, "Member");
    return { ok: true };
  });

  // ---------- Folders ----------

  app.post<{ Params: Params }>("/api/projects/:id/folders", async (request, reply) => {
    const ok = await access(request, reply, "editor");
    if (!ok) return reply;
    const parsed = CreateFolderRequest.safeParse(request.body);
    if (!parsed.success) return invalid(reply);
    const { name, parentId } = parsed.data;
    if (parentId && !(await folderInProject(ok.projectId, parentId))) {
      return notFound(reply, "Parent folder");
    }
    const [last] = await db
      .select({ n: max(folders.position) })
      .from(folders)
      .where(eq(folders.projectId, ok.projectId));
    const [row] = await db
      .insert(folders)
      .values({ projectId: ok.projectId, parentId, name, position: (last?.n ?? -1) + 1 })
      .returning();
    return reply.code(201).send({ folder: toFolder(row!) });
  });

  app.patch<{ Params: Params }>("/api/projects/:id/folders/:folderId", async (request, reply) => {
    const ok = await access(request, reply, "editor");
    if (!ok) return reply;
    const parsed = UpdateFolderRequest.safeParse(request.body);
    if (!parsed.success) return invalid(reply);
    const folderId = request.params.folderId!;
    if (!(await folderInProject(ok.projectId, folderId))) return notFound(reply, "Folder");
    const { parentId } = parsed.data;
    if (parentId) {
      // A folder can't move into itself or one of its own subfolders.
      const all = await db.select().from(folders).where(eq(folders.projectId, ok.projectId));
      const byId = new Map(all.map((f) => [f.id, f]));
      if (!byId.has(parentId)) return notFound(reply, "Parent folder");
      for (let at: string | null = parentId; at; at = byId.get(at)?.parentId ?? null) {
        if (at === folderId) return invalid(reply, "A folder can't be moved into itself");
      }
    }
    const [row] = await db
      .update(folders)
      .set(parsed.data)
      .where(eq(folders.id, folderId))
      .returning();
    return { folder: toFolder(row!) };
  });

  app.delete<{ Params: Params }>("/api/projects/:id/folders/:folderId", async (request, reply) => {
    const ok = await access(request, reply, "editor");
    if (!ok) return reply;
    const folderId = request.params.folderId!;
    if (!(await folderInProject(ok.projectId, folderId))) return notFound(reply, "Folder");
    // Subfolders go with it; their tasks stay in the project without a folder.
    await db.delete(folders).where(eq(folders.id, folderId));
    return { ok: true };
  });

  // ---------- Tasks ----------

  app.post<{ Params: Params }>("/api/projects/:id/tasks", async (request, reply) => {
    const ok = await access(request, reply, "editor");
    if (!ok) return reply;
    const parsed = CreateTaskRequest.safeParse(request.body);
    if (!parsed.success) return invalid(reply);
    const { assigneeIds, ...fields } = parsed.data;
    if (fields.folderId && !(await folderInProject(ok.projectId, fields.folderId))) {
      return notFound(reply, "Folder");
    }
    if (!(await allMembers(ok.projectId, assigneeIds))) {
      return invalid(reply, "Tasks can only be assigned to project members");
    }
    const task = await db.transaction(async (tx) => {
      const [last] = await tx
        .select({ n: max(tasks.position) })
        .from(tasks)
        .where(eq(tasks.projectId, ok.projectId));
      const [row] = await tx
        .insert(tasks)
        .values({
          ...fields,
          projectId: ok.projectId,
          createdBy: request.user!.id,
          position: (last?.n ?? -1) + 1,
        })
        .returning();
      const unique = [...new Set(assigneeIds)];
      if (unique.length > 0) {
        await tx
          .insert(taskAssignees)
          .values(unique.map((userId) => ({ taskId: row!.id, userId })));
      }
      return toTask(row!, unique);
    });
    await notifier.notify(
      task.assigneeIds.map((userId) => ({
        userId,
        kind: "taskAssigned" as const,
        projectId: ok.projectId,
        taskId: task.id,
        actorId: request.user!.id,
      })),
    );
    return reply.code(201).send({ task });
  });

  app.patch<{ Params: Params }>("/api/projects/:id/tasks/:taskId", async (request, reply) => {
    const ok = await access(request, reply, "editor");
    if (!ok) return reply;
    const parsed = UpdateTaskRequest.safeParse(request.body);
    if (!parsed.success) return invalid(reply);
    const taskId = request.params.taskId!;
    const before = await taskById(ok.projectId, taskId);
    if (!before) return notFound(reply, "Task");
    const { assigneeIds, ...fields } = parsed.data;
    if (fields.folderId && !(await folderInProject(ok.projectId, fields.folderId))) {
      return notFound(reply, "Folder");
    }
    if (assigneeIds && !(await allMembers(ok.projectId, assigneeIds))) {
      return invalid(reply, "Tasks can only be assigned to project members");
    }
    await db.transaction(async (tx) => {
      await tx
        .update(tasks)
        .set({ ...fields, updatedAt: sql`now()` })
        .where(eq(tasks.id, taskId));
      if (assigneeIds) {
        await tx.delete(taskAssignees).where(eq(taskAssignees.taskId, taskId));
        const unique = [...new Set(assigneeIds)];
        if (unique.length > 0) {
          await tx.insert(taskAssignees).values(unique.map((userId) => ({ taskId, userId })));
        }
      }
    });
    const after = (await taskById(ok.projectId, taskId))!;
    await notifyTaskChange(before, after, request.user!.id);
    return { task: after };
  });

  app.delete<{ Params: Params }>("/api/projects/:id/tasks/:taskId", async (request, reply) => {
    const ok = await access(request, reply, "editor");
    if (!ok) return reply;
    const deleted = await db
      .delete(tasks)
      .where(and(eq(tasks.id, request.params.taskId!), eq(tasks.projectId, ok.projectId)))
      .returning({ id: tasks.id });
    if (deleted.length === 0) return notFound(reply, "Task");
    return { ok: true };
  });
}
