import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    fileParallelism: false,
    include: ["tests/**/*.test.ts"],
    coverage: { include: ["src/**/*.{ts,tsx}"], reporter: ["json"] },
  },
});
