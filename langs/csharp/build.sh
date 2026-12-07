#!/usr/bin/env bash
# Build the C# worker (Cloudflare.Workers.Hosting + NativeAOT-LLVM, wasi-wasm) into dist/.
set -euo pipefail
cd "$(dirname "$0")"

# Versions must match setup.sh.
DOTNET_VERSION=10.0.404
WASI_SDK_VERSION=29.0
export WASI_SDK_PATH="${WASI_SDK_PATH:-$HOME/.cache/wasi-sdk/wasi-sdk-${WASI_SDK_VERSION}-x86_64-linux}"
if [ ! -d "$WASI_SDK_PATH/share/wasi-sysroot" ] || ! mise where "dotnet@${DOTNET_VERSION}" >/dev/null 2>&1; then
  ./setup.sh
fi
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
# The host may lack libicu (e.g. NixOS); the SDK itself runs fine without it.
export DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1

nice -n 19 mise exec "dotnet@${DOTNET_VERSION}" -- dotnet publish HelloCsharp.csproj -c Release -m:2

rm -rf dist && mkdir dist
cp bin/Release/net10.0/wasi-wasm/publish/worker/index.js bin/Release/net10.0/wasi-wasm/publish/worker/app.wasm dist/
../../scripts/opt-wasm.sh dist
