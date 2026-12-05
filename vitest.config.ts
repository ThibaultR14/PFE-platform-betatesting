import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests unitaires : rapides, sans BDD. Les *.int.test.ts passent par vitest.int.config.ts.
export default defineConfig({
  resolve: {
    // `server-only` lève une erreur hors de Next : remplacé par un module vide dans les tests.
    alias: { "server-only": fileURLToPath(new URL("./test/server-only.ts", import.meta.url)) },
  },
  test: {
    include: ["{apps,packages}/*/src/**/*.test.{ts,tsx}"],
    exclude: ["**/node_modules/**", "**/*.int.test.ts"],
    environment: "node",
    passWithNoTests: false,
  },
});
