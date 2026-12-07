#!/usr/bin/env bash
# Build the Kotlin/Wasm (wasmJs) worker into dist/.
set -euo pipefail
cd "$(dirname "$0")"
nice -n 19 mise exec -- ./gradlew --quiet --max-workers=2 wasmJsProductionExecutableCompileSync
out=build/compileSync/wasmJs/main/productionExecutable/optimized
rm -rf dist && mkdir dist
cp "$out/hello.wasm" "$out/hello.import-object.mjs" dist/
node extract-helper.mjs "$out/hello.js-builtins.mjs" dist/js-string-helper.wasm
cp glue/index.js glue/hello.js-builtins.mjs dist/
WASM_OPT_FLAGS="--enable-gc --enable-reference-types --enable-exception-handling --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-tail-call" \
  ../../scripts/opt-wasm.sh dist
