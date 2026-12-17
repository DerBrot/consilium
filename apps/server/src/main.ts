import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { openDatabase } from "./db/index.js";
import { deleteExpiredSessions } from "./auth/sessions.js";

const config = loadConfig();
const database = await openDatabase(config);
await deleteExpiredSessions(database.db);
const app = await buildApp({ config, db: database.db });

const shutdown = async () => {
  await app.close();
  await database.close();
  process.exit(0);
};
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

try {
  await app.listen({ port: config.port, host: config.host });
} catch (error) {
  app.log.error(error);
  await database.close();
  process.exit(1);
}
