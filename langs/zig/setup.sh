#!/usr/bin/env bash
# Install the pinned Zig toolchain (from ./mise.toml) and prefetch the
# workers-zig dependency. No-op when already installed.
set -euo pipefail
cd "$(dirname "$0")"
mise trust --quiet mise.toml
mise install zig
mise exec zig -- zig build --fetch
