#!/usr/bin/env bash
# Build the Java worker (TeaVM WebAssembly GC backend + hand-written JS glue) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
mise trust --quiet mise.toml
nice -n 19 mise exec -- gradle --no-daemon --quiet --max-workers=2 generateWasmGC
rm -rf dist && mkdir -p dist
cp build/teavm/wasm-gc/hello.wasm dist/hello.wasm
cp js/index.js dist/index.js
echo "pre-opt: $(wc -c <dist/hello.wasm) bytes"
# TeaVM emits WasmGC + exception handling but no target_features section.
WASM_OPT_FLAGS="--enable-gc --enable-reference-types --enable-exception-handling --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals" \
  ../../scripts/opt-wasm.sh dist
echo "post-opt: $(wc -c <dist/hello.wasm) bytes"
