#!/usr/bin/env bash
# Build the Javy (QuickJS) worker, dynamically linked: a tiny bytecode module
# plus the default QuickJS plugin, both shipped in dist/.
set -euo pipefail
cd "$(dirname "$0")"
javy="$(mise which javy)"
rm -rf dist && mkdir dist
"$javy" emit-plugin -o dist/plugin.wasm
"$javy" build -C dynamic -C plugin=dist/plugin.wasm -C source=omitted -o dist/main.wasm ../javy/src/main.js
cp index.js ../javy/src/wasi.js dist/
# main.wasm uses a passive data segment (bulk memory).
WASM_OPT_FLAGS=--enable-bulk-memory ../../scripts/opt-wasm.sh dist
