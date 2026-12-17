import { join } from "node:path";

export interface Config {
  port: number;
  host: string;
  /** PostgreSQL connection string. Without it an embedded database is used (see `dataDir`). */
  databaseUrl: string | null;
  /** Folder for the embedded database, or ":memory:" for tests. */
  dataDir: string;
  /** Send cookies only over HTTPS. On by default in production. */
  secureCookies: boolean;
  /** Whether anyone may create an account. The very first account can always be created. */
  allowSignup: boolean;
  sessionDays: number;
  logger: boolean;
}

function flag(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === "") return fallback;
  return ["1", "true", "yes", "on"].includes(value.toLowerCase());
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env.NODE_ENV === "production";
  return {
    port: Number(env.PORT ?? 3000),
    host: env.HOST ?? "127.0.0.1",
    databaseUrl: env.DATABASE_URL || null,
    dataDir: env.DATA_DIR ?? join(process.cwd(), "data", "db"),
    secureCookies: flag(env.SECURE_COOKIES, production),
    allowSignup: flag(env.ALLOW_SIGNUP, true),
    sessionDays: Number(env.SESSION_DAYS ?? 30),
    logger: flag(env.LOG_REQUESTS, true),
  };
}

export function testConfig(overrides: Partial<Config> = {}): Config {
  return {
    port: 0,
    host: "127.0.0.1",
    databaseUrl: null,
    dataDir: ":memory:",
    secureCookies: false,
    allowSignup: true,
    sessionDays: 30,
    logger: false,
    ...overrides,
  };
}
