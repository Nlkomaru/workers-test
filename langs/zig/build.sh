#!/usr/bin/env bash
# Build the Zig worker (nilslice/workers-zig SDK) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf dist zig-out
mise exec zig -- zig build -Doptimize=ReleaseSmall
mkdir -p dist
cp zig-out/bin/worker.wasm zig-out/bin/shim.js dist/
cp zig-out/bin/entry.js dist/index.js
echo "pre-opt: $(wc -c <dist/worker.wasm) bytes"
# Zig's default wasm CPU (generic) emits bulk-memory etc. but writes no
# target_features section, so tell wasm-opt which features are allowed.
WASM_OPT_FLAGS="--enable-bulk-memory --enable-bulk-memory-opt --enable-sign-ext --enable-mutable-globals --enable-nontrapping-float-to-int --enable-multivalue --enable-reference-types" \
  ../../scripts/opt-wasm.sh dist
echo "post-opt: $(wc -c <dist/worker.wasm) bytes"
