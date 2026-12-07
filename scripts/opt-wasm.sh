#!/usr/bin/env bash
# Apply the shared wasm-opt policy to every .wasm under the given directory.
# Extra wasm-opt flags (e.g. feature flags) can be passed via WASM_OPT_FLAGS.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
find "$1" -name '*.wasm' -print0 | while IFS= read -r -d '' f; do
  "$root/node_modules/.bin/wasm-opt" -Oz --strip-debug --strip-producers ${WASM_OPT_FLAGS:-} "$f" -o "$f"
done
