#!/usr/bin/env bash
# Build the Lean worker with Lasm (Lean 4 -> C -> Emscripten wasm) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
LASM="@lasm/cli@0.11.0"
export CI=1
# Release profile; Lasm brings its own pinned Lean 4.35.0 and Emscripten (see setup.sh).
rm -rf .lasm-out
nice -n 19 pnpm dlx "$LASM" build Main.lean --target workers --output .lasm-out
rm -rf dist && mkdir dist
cp -r .lasm-out/lasm .lasm-out/worker.mjs .lasm-out/THIRD_PARTY_NOTICES.txt dist/
printf 'export { default } from "./worker.mjs";\n' > dist/index.js
# Lasm strips the target_features section, so wasm-opt needs the features spelled out.
WASM_OPT_FLAGS="--enable-exception-handling --enable-threads --enable-bulk-memory --enable-bulk-memory-opt \
--enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals --enable-multivalue \
--enable-reference-types --enable-call-indirect-overlong" ../../scripts/opt-wasm.sh dist
