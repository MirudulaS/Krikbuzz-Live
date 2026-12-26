import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development, /api and /ws are proxied to the Express server.
// The server allows the origin http://localhost:5173 (CLIENT_URL).
// For other hosts, set VITE_API_URL and VITE_WS_URL in client/.env.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": { target: "http://localhost:5000", changeOrigin: false },
      "/ws": { target: "ws://localhost:5000", ws: true, changeOrigin: false },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: "./src/tests/setup.js",
    globals: true,
    css: false,
    testTimeout: 20000,
    hookTimeout: 20000,
  },
});
