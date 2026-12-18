import "varlock/auto-load";
import { bindings, defineConfig } from "cf/config";
import { ENV } from "varlock/env";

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
    // x402 settings, validated against .env.schema by varlock.
    // X402_PAY_TO is left unbound when empty, which turns payments off.
    env: {
      X402_PAY_TO: ENV.X402_PAY_TO && bindings.text(ENV.X402_PAY_TO),
      X402_NETWORK: bindings.text(ENV.X402_NETWORK),
      X402_FACILITATOR_URL: bindings.text(ENV.X402_FACILITATOR_URL),
      X402_DICE_PRICE: bindings.text(ENV.X402_DICE_PRICE),
    },
  },
});
