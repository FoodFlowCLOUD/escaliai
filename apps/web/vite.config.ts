import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  define: {
    // exigido pelo @excalidraw/excalidraw
    "process.env.IS_PREACT": JSON.stringify("false"),
  },
  build: {
    outDir: "dist",
    chunkSizeWarningLimit: 5000,
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:4818",
      "/ws": { target: "ws://127.0.0.1:4818", ws: true },
    },
  },
});
