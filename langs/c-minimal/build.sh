#!/usr/bin/env bash
# Build the freestanding C worker (no libc, hand-written JSON) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
WASI_SDK="${WASI_SDK:-$HOME/.local/opt/wasi-sdk-34.0-x86_64-linux}"
# NixOS: the prebuilt wasi-sdk clang needs libtinfo.so.6 from ncurses.
if ! "$WASI_SDK/bin/clang" --version >/dev/null 2>&1 && command -v nix >/dev/null; then
  export LD_LIBRARY_PATH="$(nix build --no-link --print-out-paths nixpkgs#ncurses.out)/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi
rm -rf dist && mkdir dist
"$WASI_SDK/bin/clang" --target=wasm32 -nostdlib -Oz \
  -Wl,--no-entry -Wl,--gc-sections -Wl,--strip-all \
  src/main.c -o dist/hello.wasm
cp src/index.js dist/index.js
../../scripts/opt-wasm.sh dist
