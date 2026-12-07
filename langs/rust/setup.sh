#!/usr/bin/env bash
# Install the wasm target and the pinned worker-build (no-op if already present).
set -euo pipefail
rustup target add wasm32-unknown-unknown
if ! worker-build --version 2>/dev/null | grep -q '^0\.9\.0$'; then
  cargo install worker-build --version 0.9.0 --locked
fi
