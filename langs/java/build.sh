#!/usr/bin/env bash
# Build the Java worker with bytebox (TeaVM WasmGC + generated Workers entry) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
mise trust --quiet mise.toml
nice -n 19 mise exec -- gradle --no-daemon --quiet --max-workers=2 buildWorker

out=build/bytebox/worker/src
rm -rf dist && mkdir -p dist
cp "$out/app.wasm-runtime.js" dist/
# bytebox loads the module as raw bytes (a Data module) and compiles it at module scope with
# the js-string builtins. Wrangler's default rules treat *.bin as Data, so rename it.
sed "s|'./app.wasmbin'|'./app.bin'|" "$out/index.ts" >dist/index.ts

# Run the shared wasm-opt policy on a .wasm copy, then ship the result as app.bin.
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cp "$out/app.wasmbin" "$tmp/app.wasm"
echo "pre-opt: $(wc -c <"$tmp/app.wasm") bytes"
# TeaVM emits WasmGC + exception handling but no target_features section.
WASM_OPT_FLAGS="--enable-gc --enable-reference-types --enable-exception-handling --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals" \
  ../../scripts/opt-wasm.sh "$tmp"
echo "post-opt: $(wc -c <"$tmp/app.wasm") bytes"
cp "$tmp/app.wasm" dist/app.bin
# Shared entry name used by the combined multi-lang Worker (deploy/)
printf 'export { default } from "./index.ts";\n' > dist/index.js
