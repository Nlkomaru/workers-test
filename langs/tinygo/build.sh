#!/usr/bin/env bash
# Build the TinyGo worker with syumai/workers-go into dist/.
set -euo pipefail
cd "$(dirname "$0")"
# Generates wasm_exec.js (TinyGo flavour), runtime.mjs and worker.mjs from the pinned SDK version.
mise exec -- go run github.com/syumai/workers-go/cmd/workers-assets-gen -mode=tinygo -o dist
mise exec -- tinygo build -o dist/app.wasm -target wasm -no-debug -opt=z .
mv dist/worker.mjs dist/index.js
../../scripts/opt-wasm.sh dist
