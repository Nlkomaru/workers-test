#!/usr/bin/env bash
# Build the Go (GOOS=js GOARCH=wasm) worker with syumai/workers-go into dist/.
set -euo pipefail
cd "$(dirname "$0")"
# Generates wasm_exec.js, runtime.mjs and worker.mjs (glue) from the pinned SDK version.
mise exec -- go run github.com/syumai/workers-go/cmd/workers-assets-gen -mode=go -o dist
GOOS=js GOARCH=wasm nice -n 19 mise exec -- go build -trimpath -ldflags="-s -w" -o dist/app.wasm .
mv dist/worker.mjs dist/index.js
# Go 1.27 emits sign-ext, nontrapping-fptoint and bulk-memory ops by default.
WASM_OPT_FLAGS="--enable-bulk-memory --enable-bulk-memory-opt --enable-sign-ext --enable-nontrapping-float-to-int --enable-mutable-globals" nice -n 19 ../../scripts/opt-wasm.sh dist
