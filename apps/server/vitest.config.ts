import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // Each test starts an embedded PostgreSQL and runs all migrations. On busy CI runners that
    // alone can take several seconds, more than Vitest's 5 s default.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
