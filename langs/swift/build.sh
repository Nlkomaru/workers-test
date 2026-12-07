#!/usr/bin/env bash
# Build the Embedded Swift worker (wasm32-unknown-wasip1, reactor) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
. ./env.sh
swiftc_env swift build -c release -j "${SWIFT_JOBS:-2}" \
  --swift-sdk "${SWIFT_TAG}_wasm-embedded" --product Hello \
  -Xswiftc -Osize \
  -Xlinker --gc-sections \
  -Xswiftc -Xclang-linker -Xswiftc -mexec-model=reactor
rm -rf dist && mkdir -p dist
cp "$(swiftc_env swift build -c release --swift-sdk "${SWIFT_TAG}_wasm-embedded" --show-bin-path)/Hello.wasm" dist/hello.wasm
cp src/index.js dist/index.js
echo "pre-opt: $(wc -c <dist/hello.wasm) bytes"
../../scripts/opt-wasm.sh dist
echo "post-opt: $(wc -c <dist/hello.wasm) bytes"
