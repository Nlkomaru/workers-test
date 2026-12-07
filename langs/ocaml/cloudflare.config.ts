import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "hello-ocaml",
    entrypoint: "./dist/index.js",
    compatibilityDate: "2026-12-01",
  },
});
