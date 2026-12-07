import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "hello-zig",
    entrypoint: "./dist/index.js",
    compatibilityDate: "2026-12-01",
    // workers-zig shim.js imports node:fs, node:process, node:tls, node:stream.
    compatibilityFlags: ["nodejs_compat"],
  },
});
