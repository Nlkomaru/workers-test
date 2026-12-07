import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "hello-kotlin",
    entrypoint: "./dist/index.js",
    compatibilityDate: "2026-12-01",
    // Ktor's web target registers shutdown hooks with process.on(); nodejs_compat provides `process`.
    compatibilityFlags: ["nodejs_compat"],
  },
});
