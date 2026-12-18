import { HTTPFacilitatorClient } from "@x402/core/server";
import { ExactEvmScheme } from "@x402/evm/exact/server";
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
// null means payments are off (X402_PAY_TO is unset). The X402_* values are
// declared and validated in .env.schema, then bound in cloudflare.config.ts.
let payment;

/** x402 middleware for /lang/<variant>/dice, configured from env. */
function x402(env) {
  if (payment !== undefined) return payment;
  if (!env.X402_PAY_TO) return (payment = null);

  const network = env.X402_NETWORK;
  const facilitator = new HTTPFacilitatorClient({ url: env.X402_FACILITATOR_URL });
  const server = new x402ResourceServer(facilitator).register(network, new ExactEvmScheme());
  payment = paymentMiddleware(
    {
      "GET /lang/:name/dice": {
        accepts: {
          scheme: "exact",
          network,
          payTo: env.X402_PAY_TO,
          price: env.X402_DICE_PRICE,
        },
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
