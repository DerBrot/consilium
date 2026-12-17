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
import { notificationRoutes } from "./notifications/routes.js";
import { NotificationHub } from "./notifications/hub.js";
import { Notifier } from "./notifications/service.js";

export interface AppDeps {
  config: Config;
  db: Db;
  hub?: NotificationHub;
}

/** Builds the HTTP app without starting it, so tests can use `app.inject`. */
export async function buildApp({
  config,
  db,
  hub = new NotificationHub(),
}: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({
    logger: config.logger,
    // Keep request bodies small by default; file uploads get their own route later.
    bodyLimit: 1024 * 1024,
    trustProxy: process.env.TRUST_PROXY === "1",
  });

  await app.register(helmet);
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  await app.register(authPlugin, { db, config });

  app.get("/api/health", async () => ({ status: "ok" }));
  await app.register(authRoutes, { db, config });
  await app.register(userRoutes, { db });
  const notifier = new Notifier(db, hub);
  await app.register(projectRoutes, { db, notifier });
  await app.register(notificationRoutes, { notifier });

  return app;
}
