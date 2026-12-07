#!/usr/bin/env bash
# Build the bare Dart (dart:js_interop) worker into dist/.
set -euo pipefail
cd "$(dirname "$0")"
dart() { mise exec -- dart "$@"; }
dart pub get --enforce-lockfile >/dev/null
rm -rf dist && mkdir -p dist
dart compile wasm -O4 --no-source-maps bin/main.dart -o dist/main.wasm
# dart2wasm emits `class CompiledApp` without `export`; export it so the entry
# can construct it from the statically imported WebAssembly.Module.
sed -i 's/^class CompiledApp\b/export class CompiledApp/' dist/main.mjs
rm -f dist/main.support.js
cp src/index.js dist/index.js
../../node_modules/.bin/wasm-as --enable-gc --enable-reference-types src/i16.wat -o dist/i16.wasm
# Enable the WasmGC feature set dart2wasm targets (same list its own wasm-opt pass uses).
WASM_OPT_FLAGS="--enable-gc --enable-reference-types --enable-exception-handling --enable-multivalue --enable-nontrapping-float-to-int --enable-sign-ext --enable-bulk-memory --enable-simd" \
  ../../scripts/opt-wasm.sh dist
