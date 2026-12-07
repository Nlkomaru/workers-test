#!/usr/bin/env bash
# Build the Swift + FoundationEssentials worker (wasm32-unknown-wasip1, reactor,
# full non-Embedded stdlib, static linking) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
. ./env.sh
sdk="${SWIFT_TAG}_wasm"
swiftc_env swift build -c release -j "${SWIFT_JOBS:-2}" \
  --swift-sdk "$sdk" --product Hello \
  -Xswiftc -Osize -Xlinker --gc-sections \
  -Xswiftc -Xclang-linker -Xswiftc -mexec-model=reactor
rm -rf dist && mkdir -p dist
cp "$(swiftc_env swift build -c release --swift-sdk "$sdk" --show-bin-path)/Hello.wasm" dist/hello.wasm
cp src/index.js dist/index.js
echo "pre-opt: $(wc -c <dist/hello.wasm) bytes"
../../scripts/opt-wasm.sh dist
echo "post-opt: $(wc -c <dist/hello.wasm) bytes"
