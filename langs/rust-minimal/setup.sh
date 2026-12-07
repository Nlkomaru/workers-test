#!/usr/bin/env bash
# Install the wasm target (no-op if already present).
set -euo pipefail
rustup target add wasm32-unknown-unknown
