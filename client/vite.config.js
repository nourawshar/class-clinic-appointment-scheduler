import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development the browser talks to Vite; Vite forwards /api to the Express
// server, so the session cookie stays same-origin (no CORS needed).
const apiTarget = process.env.VITE_API_PROXY || "http://localhost:4000";

export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.VITE_PORT) || 3000,
    strictPort: true,
    host: true,
    proxy: { "/api": { target: apiTarget, changeOrigin: false } },
  },
});
