import { defineConfig } from "vitest/config";
import next from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [next()],
  test: {
    environment: "jsdom",
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@relief/shared": path.resolve(__dirname, "../packages/shared/src/index.ts"),
    },
  },
});
