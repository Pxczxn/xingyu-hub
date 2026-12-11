import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";
import type { Plugin } from "vite";

/*
 * Dev-only: keep source modules out of the browser's disk cache.
 *
 * Vite answers `/src/**` with `Cache-Control: no-cache` + an ETag, so every
 * reload revalidates and the browser gets a `304 Not Modified`. The browser then
 * has to read the body it stored earlier. When one of those stored files is
 * unreadable — the in-app browser's cache does this after an abrupt exit, and the
 * HTTP cache sits on a path that antivirus/indexers also touch — the 304 surfaces
 * as `net::ERR_CACHE_READ_FAILURE` in the console and the module silently fails to
 * load. Nothing in the app can fix that: the failure happens below the request.
 *
 * So in dev we make every `/src/**` fetch unconditional:
 *   - drop `If-None-Match` / `If-Modified-Since` from the request, so Vite can
 *     never answer 304 and always sends a body;
 *   - rewrite any `Cache-Control` the dev server sets to `no-store`, so the
 *     browser stops storing these responses and there is nothing left to
 *     revalidate (or fail to read) on the next reload.
 *
 * Cost: ~4 MB of source re-sent per full reload over loopback, which is cheaper
 * than a module graph with holes in it. Only source modules are affected —
 * pre-bundled deps under `/node_modules/.vite/` keep their cache, and the
 * production build never runs this middleware.
 */
function devSourceWithoutCache(): Plugin {
  return {
    name: "dev-source-without-cache",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0];
        if (!path.startsWith("/src/")) {
          next();
          return;
        }
        delete req.headers["if-none-match"];
        delete req.headers["if-modified-since"];
        // Vite sets its own `Cache-Control` further down the stack; rewrite any
        // of them rather than racing the ordering.
        const setHeader = res.setHeader.bind(res);
        res.setHeader = ((name: string, value: number | string | readonly string[]) => {
          const normalized = name.toLowerCase();
          return setHeader(name, normalized === "cache-control" ? "no-store" : value);
        }) as typeof res.setHeader;
        next();
      });
    },
  };
}

// Web V2 foundation. No Next.js shim, no Legacy custom router, no Legacy screen inventory.
export default defineConfig({
  plugins: [react(), devSourceWithoutCache()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    port: 7777,
    proxy: {
      // Keep the /api/v1 backend contract; proxy to the local backend dev server.
      "/api/v1": {
        target: "http://127.0.0.1:7779",
        changeOrigin: true,
      },
      // Community chat socket. The handshake carries the community session as
      // `?token=<satoken>` in the query string (see
      // CommunityWebSocketHandshakeInterceptor), so the same dev backend serves
      // it. `ws: true` is required — without it Vite answers the upgrade with an
      // HTTP 200 and the socket never opens.
      "/ws": {
        target: "ws://127.0.0.1:7779",
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
