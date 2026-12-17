import type { FastifyInstance } from "fastify";
import { Id } from "@consilium/shared";
import type { Notifier } from "./service.js";

/** How often an idle stream sends a comment so proxies keep the connection open. */
const HEARTBEAT_MS = 25_000;

export async function notificationRoutes(app: FastifyInstance, opts: { notifier: Notifier }) {
  const { notifier } = opts;
  const open = new Set<() => void>();
  // Fastify waits for open requests on close, so end every stream when the server stops.
  app.addHook("onClose", async () => {
    for (const end of open) end();
  });

  app.get<{ Querystring: { limit?: string } }>(
    "/api/notifications",
    { preHandler: app.requireUser },
    async (request) => {
      const limit = Math.min(Math.max(Number(request.query.limit) || 30, 1), 100);
      return notifier.list(request.user!.id, limit);
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/notifications/:id/read",
    { preHandler: app.requireUser },
    async (request, reply) => {
      if (!Id.safeParse(request.params.id).success) {
        return reply.code(404).send({ error: "Notification not found" });
      }
      await notifier.markRead(request.user!.id, request.params.id);
      return { ok: true };
    },
  );

  app.post("/api/notifications/read-all", { preHandler: app.requireUser }, async (request) => {
    return { marked: await notifier.markRead(request.user!.id) };
  });

  /** Server-sent events: one `notification` event per new notification. */
  app.get("/api/notifications/stream", { preHandler: app.requireUser }, (request, reply) => {
    const raw = reply.raw;
    reply.hijack();
    raw.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
      "x-content-type-options": "nosniff",
    });
    raw.write(": connected\n\n");
    const unsubscribe = notifier.hub.subscribe(request.user!.id, (n) => {
      raw.write(`event: notification\ndata: ${JSON.stringify(n)}\n\n`);
    });
    const heartbeat = setInterval(() => raw.write(": ping\n\n"), HEARTBEAT_MS);
    const end = () => {
      clearInterval(heartbeat);
      unsubscribe();
      open.delete(end);
      if (!raw.writableEnded) raw.end();
    };
    open.add(end);
    request.raw.on("close", end);
  });
}
