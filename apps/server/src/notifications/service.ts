import { aliasedTable, and, desc, eq, inArray, isNull, count } from "drizzle-orm";
import type { NotificationKind, NotificationView, NotifiedTaskChange } from "@consilium/shared";
import type { Db } from "../db/index.js";
import { notifications, projects, tasks, users } from "../db/schema.js";
import type { NotificationHub } from "./hub.js";
import type { FastifyBaseLogger } from "fastify";
import type { Mailer } from "../mail/mailer.js";
import { addedToProjectMail, taskAssignedMail } from "../mail/templates.js";

export interface NewNotification {
  userId: string;
  kind: NotificationKind;
  projectId: string;
  taskId?: string | null;
  actorId: string;
  changes?: NotifiedTaskChange[];
}

const actors = aliasedTable(users, "actors");

/** Creates notifications and pushes them to open browser tabs. */
export class Notifier {
  constructor(
    private readonly db: Db,
    readonly hub: NotificationHub,
    private readonly mailer: Mailer,
    private readonly publicUrl: string,
    private readonly log: FastifyBaseLogger,
  ) {}

  async notify(entries: NewNotification[]): Promise<void> {
    // Nobody is notified about their own actions.
    const rows = entries
      .filter((e) => e.userId !== e.actorId)
      .map((e) => ({
        userId: e.userId,
        kind: e.kind,
        projectId: e.projectId,
        taskId: e.taskId ?? null,
        actorId: e.actorId,
        changes: (e.changes ?? []).join(","),
      }));
    if (rows.length === 0) return;
    const inserted = await this.db
      .insert(notifications)
      .values(rows)
      .returning({ id: notifications.id });
    const views = await this.load(
      inArray(
        notifications.id,
        inserted.map((r) => r.id),
      ),
    );
    for (const view of views) this.hub.publish(view);
    // Email is only for the important kinds, and never delays the request.
    void this.email(views.filter((v) => v.kind !== "taskUpdated")).catch((error: unknown) =>
      this.log.error({ error }, "Could not send notification email"),
    );
  }

  private async email(views: NotificationView[]): Promise<void> {
    if (!this.mailer.enabled || views.length === 0) return;
    const recipients = await this.db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(
        and(
          inArray(users.id, [...new Set(views.map((v) => v.userId))]),
          eq(users.emailNotifications, true),
        ),
      );
    const emailOf = new Map(recipients.map((r) => [r.id, r.email]));
    for (const v of views) {
      const to = emailOf.get(v.userId);
      if (!to) continue;
      const url = `${this.publicUrl}/#project=${v.projectId}${v.taskId ? `&task=${v.taskId}` : ""}`;
      await this.mailer.send(
        v.kind === "addedToProject"
          ? addedToProjectMail(to, v.actorName, v.projectName, url)
          : taskAssignedMail(to, v.actorName, v.taskTitle ?? "a task", v.projectName, url),
      );
    }
  }

  async list(
    userId: string,
    limit: number,
  ): Promise<{ notifications: NotificationView[]; unread: number }> {
    const list = await this.load(eq(notifications.userId, userId), limit);
    const [row] = await this.db
      .select({ n: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
    return { notifications: list, unread: row?.n ?? 0 };
  }

  async markRead(userId: string, id?: string): Promise<number> {
    const where = and(
      eq(notifications.userId, userId),
      isNull(notifications.readAt),
      ...(id ? [eq(notifications.id, id)] : []),
    );
    const rows = await this.db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(where)
      .returning({ id: notifications.id });
    return rows.length;
  }

  private async load(where: ReturnType<typeof eq>, limit = 100): Promise<NotificationView[]> {
    const rows = await this.db
      .select({
        n: notifications,
        actorName: actors.displayName,
        projectName: projects.name,
        taskTitle: tasks.title,
      })
      .from(notifications)
      .innerJoin(actors, eq(actors.id, notifications.actorId))
      .innerJoin(projects, eq(projects.id, notifications.projectId))
      .leftJoin(tasks, eq(tasks.id, notifications.taskId))
      .where(where)
      .orderBy(desc(notifications.createdAt))
      .limit(limit);
    return rows.map(({ n, actorName, projectName, taskTitle }) => ({
      id: n.id,
      userId: n.userId,
      kind: n.kind,
      projectId: n.projectId,
      taskId: n.taskId,
      actorId: n.actorId,
      readAt: n.readAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
      actorName,
      projectName,
      taskTitle: taskTitle ?? null,
      changes: n.changes ? (n.changes.split(",") as NotifiedTaskChange[]) : [],
    }));
  }
}
