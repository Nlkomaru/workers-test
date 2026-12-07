#!/usr/bin/env bash
# Build the C worker (cJSON + wasi-libc, reactor model) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
WASI_SDK="${WASI_SDK:-$HOME/.local/opt/wasi-sdk-34.0-x86_64-linux}"
# NixOS: the prebuilt wasi-sdk clang needs libtinfo.so.6 from ncurses.
if ! "$WASI_SDK/bin/clang" --version >/dev/null 2>&1 && command -v nix >/dev/null; then
  export LD_LIBRARY_PATH="$(nix build --no-link --print-out-paths nixpkgs#ncurses.out)/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi
rm -rf dist && mkdir dist
"$WASI_SDK/bin/clang" --target=wasm32-wasip1 --sysroot="$WASI_SDK/share/wasi-sysroot" \
  -mexec-model=reactor -Oz -flto -Wl,--gc-sections -Wl,--strip-all \
  -Ivendor/cjson src/main.c vendor/cjson/cJSON.c -o dist/hello.wasm
cp src/index.js dist/index.js
../../scripts/opt-wasm.sh dist
