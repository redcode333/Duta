import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts", "scripts/**/*.test.ts", "src/**/*.test.{ts,tsx}"],
    environment: "node",
    passWithNoTests: true,
  },
});
