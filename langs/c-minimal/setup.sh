#!/usr/bin/env bash
# Install the pinned wasi-sdk into ~/.local/opt (no-op if already present).
set -euo pipefail
VER=34
DIR="$HOME/.local/opt/wasi-sdk-$VER.0-x86_64-linux"
if [ -x "$DIR/bin/clang" ]; then exit 0; fi
mkdir -p "$HOME/.local/opt"
curl -fsSL "https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-$VER/wasi-sdk-$VER.0-x86_64-linux.tar.gz" \
  | tar xz -C "$HOME/.local/opt"
