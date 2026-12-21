import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Exclude the legacy tsx-style tests — they use `process.exit` and don't
    // follow vitest's describe/it pattern. They're still runnable via
    // `npx tsx tests/legal-corpus/stubs.test.ts` for manual smoke testing.
    exclude: ["tests/legal-corpus/**/*.test.ts", "node_modules/**", "dist/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      include: ["src/lib/**/*.ts"],
      exclude: ["src/lib/mock-data.ts", "src/**/*.d.ts"],
    },
    server: {
      deps: {
        // Inline `server-only` so it doesn't throw "cannot be imported from
        // a Client Component" in the test environment. We're testing server
        // modules directly, so the guard is a no-op.
        inline: [/server-only/],
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // Stub server-only as an empty module — same approach Next.js uses
      // when bundling for the client.
      "server-only": path.resolve(__dirname, "tests/__mocks__/server-only.ts"),
    },
  },
});
