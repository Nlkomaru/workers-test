// Measure the upload bundle that `cf build` produced for one language variant.
// Usage: node scripts/measure.mjs <lang>
// Writes results/<lang>.json with raw and gzip sizes per file and in total.
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";
import { gzipSync } from "node:zlib";

const lang = process.argv[2];
if (!lang) {
  console.error("usage: node scripts/measure.mjs <lang>");
  process.exit(1);
}
const root = new URL("..", import.meta.url).pathname;
const bundle = join(root, "langs", lang, ".cloudflare/output/v1/workers/default/bundle");

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

const files = walk(bundle).map((p) => {
  const buf = readFileSync(p);
  return {
    file: relative(bundle, p),
    kind: p.endsWith(".wasm") ? "wasm" : p.match(/\.m?js$/) ? "js" : "other",
    raw: buf.length,
    gzip: gzipSync(buf, { level: 9 }).length,
  };
});
const sum = (k, f = () => true) => files.filter(f).reduce((a, x) => a + x[k], 0);
const result = {
  lang,
  measuredAt: new Date().toISOString(),
  files,
  wasmRaw: sum("raw", (x) => x.kind === "wasm"),
  jsRaw: sum("raw", (x) => x.kind === "js"),
  totalRaw: sum("raw"),
  totalGzip: sum("gzip"),
};
mkdirSync(join(root, "results"), { recursive: true });
writeFileSync(join(root, "results", `${lang}.json`), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result, null, 2));
