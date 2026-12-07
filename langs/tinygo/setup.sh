#!/usr/bin/env bash
# Install the pinned toolchain from ./mise.toml and fetch Go modules. Idempotent.
set -euo pipefail
cd "$(dirname "$0")"
command -v mise >/dev/null || { echo "mise is required" >&2; exit 1; }
mise trust --quiet ./mise.toml
mise install go tinygo
mise exec -- go mod download
