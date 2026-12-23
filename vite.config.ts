import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Set BASE_PATH when the site is not served from the domain root (e.g. GitHub Pages).
const base = process.env.BASE_PATH ?? "/";

export default defineConfig({
  base,
  plugins: [react()],
  define: { CESIUM_BASE_URL: JSON.stringify(`${base}cesium/`) },
  test: { environment: "happy-dom" },
  // Cesium is one large vendor chunk by nature.
  build: { chunkSizeWarningLimit: 6000 },
});
