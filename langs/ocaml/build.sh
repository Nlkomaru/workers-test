#!/usr/bin/env bash
# Build the OCaml worker (wasm_of_ocaml, WasmGC) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
source ./env.sh
run() { mise exec -- opam exec --switch="$OPAM_SWITCH" -- "$@"; }
[ "$(run ocamlc -version)" = "$OCAML_VERSION" ] || { echo "expected OCaml $OCAML_VERSION (run ./setup.sh)" >&2; exit 1; }
[ "$(run wasm_of_ocaml --version)" = "$JSOO_VERSION" ] || { echo "expected wasm_of_ocaml $JSOO_VERSION" >&2; exit 1; }
run dune build --profile release -j2 ./src/hello.bc.wasm.js
rm -rf dist && mkdir dist
wasm=(_build/default/src/hello.bc.wasm.assets/*.wasm)
[ "${#wasm[@]}" = 1 ] || { echo "expected one wasm asset, got ${#wasm[@]}" >&2; exit 1; }
cp "${wasm[0]}" dist/hello.wasm
chmod u+w dist/hello.wasm
node glue/gen-entry.mjs _build/default/src/hello.bc.wasm.js hello.wasm dist/index.js
WASM_OPT_FLAGS="--enable-gc --enable-reference-types --enable-bulk-memory --enable-multivalue --enable-tail-call --enable-exception-handling --enable-nontrapping-float-to-int --enable-sign-ext" ../../scripts/opt-wasm.sh dist
