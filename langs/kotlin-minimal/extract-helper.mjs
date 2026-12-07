// Extract the inline helper module bytes from the generated js-builtins file
// and write them as a standalone .wasm so they can be imported statically.
import { readFileSync, writeFileSync } from "node:fs";
const [src, out] = process.argv.slice(2);
const m = readFileSync(src, "utf8").match(/new Uint8Array\(\[([^\]]+)\]\)/);
if (!m) throw new Error(`helper bytes not found in ${src}`);
writeFileSync(out, Uint8Array.from(m[1].split(",").map((x) => Number(x.trim()))));
