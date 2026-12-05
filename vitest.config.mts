import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts"],
    // Даты в тестах считаются по московскому времени, чтобы результат не зависел от машины.
    env: { TZ: "Europe/Moscow" },
  },
});
