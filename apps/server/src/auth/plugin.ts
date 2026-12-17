import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import fp from "fastify-plugin";
import { CSRF_HEADER } from "@consilium/shared";
import type { Config } from "../config.js";
import type { Db } from "../db/index.js";
import { SESSION_COOKIE, findSessionUser, type UserRow } from "./sessions.js";

declare module "fastify" {
  interface FastifyRequest {
    user: UserRow | null;
  }
  interface FastifyInstance {
    requireUser(request: FastifyRequest, reply: FastifyReply): Promise<void>;
    requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void>;
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Host part of an Origin header, or null for opaque origins such as "null". */
function originHost(origin: string): string | null {
  try {
    return new URL(origin).host || null;
  } catch {
    return null;
  }
}

/**
 * Loads the signed-in user from the session cookie and blocks cross-site requests.
 *
 * Session cookies are SameSite=Strict. In addition, every state-changing request must carry
 * a custom header, which a browser never sends cross-site without a CORS preflight we don't
 * allow, and an Origin header that matches the host when one is sent.
 */
export const authPlugin = fp(async (app: FastifyInstance, opts: { db: Db; config: Config }) => {
  app.decorateRequest("user", null);

  app.addHook("onRequest", async (request, reply) => {
    if (!SAFE_METHODS.has(request.method)) {
      if (request.headers[CSRF_HEADER] !== "1") {
        return reply.code(403).send({ error: "Missing request header" });
      }
      const origin = request.headers.origin;
      if (origin && originHost(origin) !== request.headers.host) {
        return reply.code(403).send({ error: "Cross-site request blocked" });
      }
    }

    const token = request.cookies[SESSION_COOKIE];
    if (token) request.user = await findSessionUser(opts.db, token);
  });

  app.decorate("requireUser", async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user) return reply.code(401).send({ error: "Not signed in" });
  });

  app.decorate("requireAdmin", async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user) return reply.code(401).send({ error: "Not signed in" });
    if (request.user.systemRole !== "admin") {
      return reply.code(403).send({ error: "Only admins can do this" });
    }
  });
});
