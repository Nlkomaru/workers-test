#!/usr/bin/env bash
# Install the pinned toolchain for this variant (idempotent, no sudo):
#   .NET SDK 10.0.404 via mise, WASI SDK 29.0 into ~/.cache/wasi-sdk.
# Keep the versions in sync with build.sh.
set -euo pipefail
cd "$(dirname "$0")"

DOTNET_VERSION=10.0.404
WASI_SDK_VERSION=29.0
WASI_SDK_PATH="${WASI_SDK_PATH:-$HOME/.cache/wasi-sdk/wasi-sdk-${WASI_SDK_VERSION}-x86_64-linux}"

mise install "dotnet@${DOTNET_VERSION}"

if [ ! -d "$WASI_SDK_PATH/share/wasi-sysroot" ]; then
  mkdir -p "$(dirname "$WASI_SDK_PATH")"
  curl -fsSL --retry 3 "https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-${WASI_SDK_VERSION%%.*}/wasi-sdk-${WASI_SDK_VERSION}-x86_64-linux.tar.gz" \
    | tar -xz -C "$(dirname "$WASI_SDK_PATH")"
fi
