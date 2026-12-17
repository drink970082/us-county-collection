import { defineConfig } from "vite";
// Relative base: works on GitHub Pages under any repository name.
export default defineConfig({ base: "./", worker: { format: "es" }, build: { chunkSizeWarningLimit: 1500 } });
