#!/usr/bin/env bash
# Build the TinyGo worker with syumai/workers-go into dist/.
set -euo pipefail
cd "$(dirname "$0")"
# Generates wasm_exec.js (TinyGo flavour), runtime.mjs and worker.mjs from the pinned SDK version.
mise exec -- go run github.com/syumai/workers-go/cmd/workers-assets-gen -mode=tinygo -o dist
nice -n 19 mise exec -- tinygo build -o dist/app.wasm -target wasm -no-debug -opt=z .
mv dist/worker.mjs dist/index.js
# workers-go v0.36.0 ships an older TinyGo wasm_exec.js without the `runtime.walltime`
# import that TinyGo 0.45 needs (used by time.Now). Add it the way upstream 0.45 does.
grep -q '"runtime.walltime"' dist/wasm_exec.js || sed -i 's|^\(\t*\)"runtime.ticks": () => {|\1"runtime.walltime": () => BigInt(Date.now()) * 1000000n,\n&|' dist/wasm_exec.js
grep -q '"runtime.walltime"' dist/wasm_exec.js
nice -n 19 ../../scripts/opt-wasm.sh dist
