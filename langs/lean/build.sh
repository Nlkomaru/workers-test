#!/usr/bin/env bash
# Build the Lean worker with Lasm (Lean 4 -> C -> Emscripten wasm) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
export CI=1
# Release profile, Workers target: dist/worker.mjs (entry), dist/lasm/program.{wasm,mjs} + host.
# Lasm (devDependency @lasm/cli, pinned) brings its own Lean 4.35.0 and Emscripten.
rm -rf dist
pnpm exec lasm build Main.lean --target workers --output dist
rm -f dist/wrangler.toml  # cloudflare.config.ts is the config
# Lasm strips the target_features section, so wasm-opt needs the features spelled out.
WASM_OPT_FLAGS="--enable-exception-handling --enable-threads --enable-bulk-memory --enable-bulk-memory-opt \
--enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals --enable-multivalue \
--enable-reference-types --enable-call-indirect-overlong" ../../scripts/opt-wasm.sh dist
printf 'export { default } from "./worker.mjs";
' > dist/index.js
