#!/usr/bin/env bash
# Build the AssemblyScript worker into dist/.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist
# --bindings raw emits dist/hello.js exporting only instantiate(module, imports),
# which accepts a pre-compiled WebAssembly.Module (no fetch / compile from bytes).
pnpm exec asc src/index.ts --optimize --shrinkLevel 2 --runtime stub --bindings raw -o dist/hello.wasm
rm -f dist/hello.d.ts
cp src/worker.js dist/index.js
# AS enables bulk-memory (and other post-MVP features) by default.
WASM_OPT_FLAGS="--enable-bulk-memory --enable-sign-ext --enable-nontrapping-float-to-int --enable-mutable-globals" ../../scripts/opt-wasm.sh dist
