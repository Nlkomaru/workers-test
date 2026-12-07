// Rewrite the compiler-generated hello.js-builtins.mjs (JS polyfill of the
// `wasm:js-string` builtins) for Workers: every inline
// `new WebAssembly.Module(new Uint8Array([...]))` (runtime compilation, which
// Workers forbid) becomes a static import of a .wasm file written next to it.
// Usage: node static-wasm-helpers.mjs <generated js-builtins.mjs> <out dir>
import { readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

const [src, outDir] = process.argv.slice(2);
const imports = [];
const code = readFileSync(src, "utf8").replace(
  /new WebAssembly\.Module\(new Uint8Array\(\[([^\]]+)\]\)\)/g,
  (_, bytes) => {
    const name = `jsStringHelper${imports.length}`;
    const file = `js-string-helper-${imports.length}.wasm`;
    writeFileSync(join(outDir, file), Uint8Array.from(bytes.split(",").map((x) => Number(x.trim()))));
    imports.push(`import ${name} from "./${file}";`);
    return name;
  },
);
writeFileSync(join(outDir, basename(src)), `${imports.join("\n")}\n${code}`);
