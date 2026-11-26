import { defineConfig } from "vite";

export default defineConfig({
  server: {
    host: "127.0.0.1",
    port: 26100,
    strictPort: true,
    proxy: {
      "/ws": {
        target: "http://127.0.0.1:26101",
        ws: true,
      },
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
