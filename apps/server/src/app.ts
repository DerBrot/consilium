import Fastify, { type FastifyInstance } from "fastify";

export interface AppOptions {
  logger?: boolean;
}

/** Builds the HTTP app without starting it, so tests can use `app.inject`. */
export function buildApp(options: AppOptions = {}): FastifyInstance {
  const app = Fastify({
    logger: options.logger ?? false,
    // Keep request bodies small by default; file uploads get their own route later.
    bodyLimit: 1024 * 1024,
  });

  app.get("/api/health", async () => ({ status: "ok" }));

  return app;
}
