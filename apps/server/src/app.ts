import Fastify, { type FastifyInstance } from "fastify";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import type { Config } from "./config.js";
import type { Db } from "./db/index.js";
import { authPlugin } from "./auth/plugin.js";
import { authRoutes } from "./auth/routes.js";
import { userRoutes } from "./users/routes.js";
import { projectRoutes } from "./projects/routes.js";
import { attachmentRoutes } from "./attachments/routes.js";
import { notificationRoutes } from "./notifications/routes.js";
import { NotificationHub } from "./notifications/hub.js";
import { Notifier } from "./notifications/service.js";
import { createMailer, type Mailer } from "./mail/mailer.js";

export interface AppDeps {
  config: Config;
  db: Db;
  hub?: NotificationHub;
  mailer?: Mailer;
}

/** Builds the HTTP app without starting it, so tests can use `app.inject`. */
export async function buildApp({
  config,
  db,
  hub = new NotificationHub(),
  mailer,
}: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({
    logger: config.logger,
    // Keep request bodies small by default; file uploads have their own limit.
    bodyLimit: 1024 * 1024,
    trustProxy: process.env.TRUST_PROXY === "1",
  });

  await app.register(helmet);
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  await app.register(authPlugin, { db, config });
  const mail = mailer ?? createMailer(config);

  app.get("/api/health", async () => ({ status: "ok" }));
  await app.register(authRoutes, { db, config, mailer: mail });
  await app.register(userRoutes, { db });
  const notifier = new Notifier(db, hub, mail, config.publicUrl, app.log);
  await app.register(projectRoutes, { db, notifier });
  await app.register(attachmentRoutes, { db, maxBytes: config.maxAttachmentBytes });
  await app.register(notificationRoutes, { notifier });

  return app;
}
