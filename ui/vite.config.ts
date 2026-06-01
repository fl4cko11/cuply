import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: "./",
  build: {
    outDir: path.resolve(here, "../dist/control-ui"),
    emptyOutDir: true,
    sourcemap: true,
  },
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    proxy: {
      "/api_usage": {
        target: process.env.LUMERIS_USAGE_API_PROXY_TARGET || "http://127.0.0.1:8400",
        changeOrigin: true,
        rewrite: (value) => value.replace(/^\/api_usage/, ""),
      },
    },
  },
});
