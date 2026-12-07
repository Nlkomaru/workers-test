#!/usr/bin/env bash
# Build the bare no_std Rust core and copy the hand-written glue into dist/.
set -euo pipefail
cd "$(dirname "$0")"
cargo build --release --target wasm32-unknown-unknown
rm -rf dist && mkdir dist
cp target/wasm32-unknown-unknown/release/hello_minimal.wasm dist/hello.wasm
cp js/index.js dist/index.js
../../scripts/opt-wasm.sh dist
