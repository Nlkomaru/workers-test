#!/usr/bin/env bash
# Build the Rust worker (workers-rs) into dist/.
set -euo pipefail
cd "$(dirname "$0")"
worker-build --release
rm -rf dist && cp -r build dist
../../scripts/opt-wasm.sh dist
