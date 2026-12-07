#!/usr/bin/env bash
# Build the Haskell worker (WAI app on workers-hs, GHC wasm backend) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
PREFIX="$HOME/.local/share/ghc-wasm-meta-6900cbe"
# shellcheck disable=SC1091
source "$PREFIX/env"
wasm32-wasi-cabal build -j2 exe:hello
# tail: a first build also prints git output from fetching workers-hs.
wasm="$(wasm32-wasi-cabal list-bin exe:hello | tail -n 1)"
rm -rf dist && mkdir -p dist
cp "$wasm" dist/hello.wasm
# Generate the JSFFI glue (ghc_wasm_jsffi import module) that makeWorker needs.
node "$(wasm32-wasi-ghc --print-libdir)/post-link.mjs" -i dist/hello.wasm -o dist/ghc_wasm_jsffi.js
cp src/index.js dist/index.js
echo "pre-opt: $(wc -c <dist/hello.wasm) bytes"
../../scripts/opt-wasm.sh dist
echo "post-opt: $(wc -c <dist/hello.wasm) bytes"
