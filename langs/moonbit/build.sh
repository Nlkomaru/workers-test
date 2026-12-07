#!/usr/bin/env bash
# Build the MoonBit worker (wasm-gc target) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
MOON_VERSION=0.1.20261126
export MOON_HOME="$HOME/.local/share/moonbit/$MOON_VERSION"
export PATH="$MOON_HOME/bin:$PATH"
moon version | grep -q "^moon $MOON_VERSION " || echo "warning: expected moon $MOON_VERSION, got $(moon version | head -1)" >&2
moon build --target wasm-gc --release
rm -rf dist && mkdir dist
cp _build/wasm-gc/release/build/hello.wasm dist/hello.wasm
cp js/index.js dist/index.js
WASM_OPT_FLAGS="--enable-gc --enable-reference-types --enable-bulk-memory --enable-multivalue --enable-tail-call --enable-exception-handling --enable-nontrapping-float-to-int --enable-sign-ext" ../../scripts/opt-wasm.sh dist
