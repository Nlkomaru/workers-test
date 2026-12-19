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
    // A pay-to address left empty is not bound, which skips its networks.
    env: {
      X402_EVM_PAY_TO: ENV.X402_EVM_PAY_TO && bindings.text(ENV.X402_EVM_PAY_TO),
      X402_SOLANA_PAY_TO: ENV.X402_SOLANA_PAY_TO && bindings.text(ENV.X402_SOLANA_PAY_TO),
      X402_NETWORKS: bindings.text(ENV.X402_NETWORKS),
      X402_FACILITATOR_URL: bindings.text(ENV.X402_FACILITATOR_URL),
      X402_DICE_PRICE: bindings.text(ENV.X402_DICE_PRICE),
      // Values are uploaded by scripts/deploy.mjs with --secrets-file.
      PAYAI_API_KEY_ID: ENV.PAYAI_API_KEY_ID && bindings.secret(),
      PAYAI_API_KEY_SECRET: ENV.PAYAI_API_KEY_SECRET && bindings.secret(),
    },
  },
});
