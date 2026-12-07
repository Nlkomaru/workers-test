#!/usr/bin/env bash
# Build the Zig worker (wasm32-freestanding + hand-written JS glue) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist
mise exec zig -- zig build-exe src/main.zig \
  -target wasm32-freestanding -O ReleaseSmall -fno-entry -rdynamic \
  -femit-bin=dist/hello.wasm
rm -f dist/hello.wasm.o
cp src/index.js dist/index.js
echo "pre-opt: $(wc -c <dist/hello.wasm) bytes"
# Zig's default wasm CPU (generic) emits bulk-memory etc. but writes no
# target_features section, so tell wasm-opt which features are allowed.
WASM_OPT_FLAGS="--enable-bulk-memory --enable-bulk-memory-opt --enable-sign-ext --enable-mutable-globals --enable-nontrapping-float-to-int --enable-multivalue --enable-reference-types" \
  ../../scripts/opt-wasm.sh dist
echo "post-opt: $(wc -c <dist/hello.wasm) bytes"
