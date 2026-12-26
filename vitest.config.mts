import { defineConfig } from "vitest/config";

export default defineConfig({
  // `@/…` means the same in a test as in the app (tsconfig.json).
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
