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

export default {
  async fetch(request, env, ctx) {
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
  },
};
