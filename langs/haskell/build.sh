#!/usr/bin/env bash
# Build the Haskell worker (GHC wasm backend, WASI reactor + JSFFI) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
PREFIX="$HOME/.local/share/ghc-wasm-meta-6900cbe"
# shellcheck disable=SC1091
source "$PREFIX/env"
wasm32-wasi-cabal build -j2 exe:hello
wasm="$(wasm32-wasi-cabal list-bin exe:hello)"
rm -rf dist && mkdir -p dist
cp "$wasm" dist/hello.wasm
# Generate the JSFFI glue (ghc_wasm_jsffi import module) from the linked wasm.
node "$(wasm32-wasi-ghc --print-libdir)/post-link.mjs" -i dist/hello.wasm -o dist/ghc_wasm_jsffi.js
cp src/index.js dist/index.js
echo "pre-opt: $(wc -c <dist/hello.wasm) bytes"
../../scripts/opt-wasm.sh dist
echo "post-opt: $(wc -c <dist/hello.wasm) bytes"
