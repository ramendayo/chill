import { defineConfig } from "vite";

export default defineConfig(({ command, isPreview }) => ({
  // GitHub Pages serves the site from /<repository>/. The deploy workflow passes the actual
  // repository name with --base, so this default only matters for local builds.
  // `vite preview` must use the same base as the build it serves; only the dev server
  // stays at the root for convenience.
  base: command === "serve" && !isPreview ? "/" : "/chill/",
}));
