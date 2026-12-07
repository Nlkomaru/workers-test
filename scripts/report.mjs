// Build the size table from results/*.json and write it into README.md
// between the <!-- results:start --> and <!-- results:end --> markers.
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const dir = join(root, "results");
const rows = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")))
  .sort((a, b) => a.totalGzip - b.totalGzip);

const kb = (n) => (n / 1024).toFixed(1);
const num = (n, digits = 1) => (typeof n === "number" ? n.toFixed(digits) : "—");
const table = [
  "| Variant | gzip (KiB) | raw (KiB) | wasm (KiB) | JS (KiB) | cloc | compile (s) | first (ms) | p50 (ms) | check |",
  "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |",
  ...rows.map(
    (r) =>
      `| [${r.lang}](langs/${r.lang}/) | ${kb(r.totalGzip)} | ${kb(r.totalRaw)} | ${kb(r.wasmRaw)} | ${kb(r.jsRaw)} | ${r.cloc?.code ?? "—"} | ${num(r.compile?.seconds)} | ${num(r.latency?.firstMs)} | ${num(r.latency?.p50Ms, 2)} | ${r.check ?? "—"} |`,
  ),
].join("\n");

const readme = join(root, "README.md");
const start = "<!-- results:start -->";
const end = "<!-- results:end -->";
const src = existsSync(readme) ? readFileSync(readme, "utf8") : `${start}\n${end}\n`;
const out = src.replace(new RegExp(`${start}[\\s\\S]*?${end}`), `${start}\n${table}\n${end}`);
writeFileSync(readme, out);
console.log(table);
