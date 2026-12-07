import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "hello-java",
    entrypoint: "./dist/index.js",
    compatibilityDate: "2026-12-01",
  },
});
