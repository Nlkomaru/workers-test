import { defineConfig } from "cf/config";

// One Worker for everything: the docs site as static assets, and every
// language variant bundled in and loaded lazily under /lang/<variant>/*.
export default defineConfig({
  worker: {
    name: "multi-lang",
    entrypoint: "./src/router.js",
    compatibilityDate: "2026-12-01",
    // The workers-zig SDK shim imports node:* modules.
    compatibilityFlags: ["nodejs_compat"],
    assets: {
      notFoundHandling: "404-page",
      runWorkerFirst: ["/lang", "/lang/*"],
    },
  },
});
