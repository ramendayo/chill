import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  // GitHub Pages serves the site from /<repository>/. The deploy workflow passes the actual
  // repository name with --base, so this default only matters for local `npm run build`.
  // The dev server stays at the root for convenience.
  base: command === "build" ? "/chill/" : "/",
}));
