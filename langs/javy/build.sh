#!/usr/bin/env bash
# Build the Javy (QuickJS) worker, statically linked, into dist/.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf dist && mkdir dist
"$(mise which javy)" build -C source=omitted -J simd-json-builtins=n -o dist/main.wasm src/main.js
cp src/index.js src/wasi.js dist/
../../scripts/opt-wasm.sh dist
