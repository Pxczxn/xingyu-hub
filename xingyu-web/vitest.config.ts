/// <reference types="vitest" />
import { defineConfig } from "vitest/config";
import { fileURLToPath, URL } from "node:url";

/*
 * No @vitejs/plugin-react here on purpose:
 * vitest 3.x bundles its own Vite, whose Plugin type is incompatible with the
 * Vite 8 (rolldown) plugin used by vite.config.ts. Tests only need the JSX
 * transform, which esbuild already provides via tsconfig `jsx: react-jsx`.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    globals: true,
    environment: "happy-dom",
    setupFiles: ["./vitest.setup.ts"],
    css: false,
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    /*
     * 2026-12-22：默认 5000ms 与 setup 里 asyncUtilTimeout 相同，30+ 文件并行时
     * jsdom transform/环境准备会挤占同一预算，出现「单跑全绿、并跑偶发超时」的
     * 抖动（app-layout-messages / guards / exploration.api / editor-page 等轮流中招）。
     * 提高用例超时不改变任何断言语义，只给慢轮次留余量。
     */
    testTimeout: 20000,
  },
});
