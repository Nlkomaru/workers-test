#!/usr/bin/env bash
# Install the pinned javy release from ./mise.toml. Idempotent.
set -euo pipefail
cd "$(dirname "$0")"
command -v mise >/dev/null || { echo "mise is required" >&2; exit 1; }
mise trust --quiet ./mise.toml
mise install github:bytecodealliance/javy
