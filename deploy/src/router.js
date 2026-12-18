import { createPayAIAuthHeaders } from "@payai/facilitator";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { ExactSvmScheme } from "@x402/svm/exact/server";
import { paymentMiddleware, x402ResourceServer } from "@x402/hono";
import { Hono } from "hono";
import { variants } from "./variants.gen.js";

const loaded = new Map();

/** Load a variant's worker module once per isolate. */
function load(name) {
  let mod = loaded.get(name);
  if (!mod) {
    mod = variants[name]();
    loaded.set(name, mod);
  }
  return mod;
}

async function route(request, env, ctx) {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/lang(?:\/([^/]+)(\/.*)?)?\/?$/);
  if (!match) return env.ASSETS.fetch(request);

  const [, name, rest] = match;
  if (!name) {
    return Response.json({ variants: Object.keys(variants), endpoints: ["/hello", "/dice?sides=N", "/time"] });
  }
  if (!Object.hasOwn(variants, name)) {
    return new Response(`unknown variant: ${name}\n`, { status: 404 });
  }

  // Each variant sees paths without the /lang/<name> prefix (SPEC.md).
  const inner = new Request(new URL((rest ?? "/") + url.search, url.origin), request);
  const entry = (await load(name)).default;
  // workers-rs exports a WorkerEntrypoint class; the rest export { fetch }.
  if (typeof entry === "function") return new entry(ctx, env).fetch(inner);
  return entry.fetch(inner, env, ctx);
}

// Built on the first /dice request, since env is only available per request.
// null means payments are off (no network has a pay-to address). The X402_*
// values are declared and validated in .env.schema, then bound in
// cloudflare.config.ts.
let payment;

/** Receiving address and server scheme for a CAIP-2 network family. */
const FAMILIES = {
  eip155: { payTo: (env) => env.X402_EVM_PAY_TO, scheme: () => new ExactEvmScheme() },
  solana: { payTo: (env) => env.X402_SOLANA_PAY_TO, scheme: () => new ExactSvmScheme() },
};

/** x402 middleware for /lang/<variant>/dice, configured from env. */
function x402(env) {
  if (payment !== undefined) return payment;

  // One payment option per network with a pay-to address, in X402_NETWORKS order.
  const accepts = env.X402_NETWORKS.split(",").flatMap((network) => {
    const family = FAMILIES[network.split(":")[0]];
    if (!family) throw new Error(`unsupported x402 network: ${network}`);
    const payTo = family.payTo(env);
    return payTo ? [{ scheme: "exact", network, payTo, price: env.X402_DICE_PRICE }] : [];
  });
  if (accepts.length === 0) return (payment = null);

  const facilitator = new HTTPFacilitatorClient({
    url: env.X402_FACILITATOR_URL,
    // PayAI API key, when set: a short-lived Ed25519 JWT on each facilitator call.
    createAuthHeaders:
      env.PAYAI_API_KEY_ID && env.PAYAI_API_KEY_SECRET
        ? createPayAIAuthHeaders(env.PAYAI_API_KEY_ID, env.PAYAI_API_KEY_SECRET)
        : undefined,
  });
  const server = new x402ResourceServer(facilitator);
  for (const { network } of accepts) server.register(network, FAMILIES[network.split(":")[0]].scheme());

  payment = paymentMiddleware(
    {
      "GET /lang/:name/dice": {
        accepts,
        description: "Roll a die in a WebAssembly language variant",
        mimeType: "application/json",
      },
    },
    server,
  );
  return payment;
}

const app = new Hono();

app.use("/lang/:name/dice", (c, next) => {
  const mw = x402(c.env);
  return mw ? mw(c, next) : next();
});

app.all("*", (c) => route(c.req.raw, c.env, c.executionCtx));

export default app;
