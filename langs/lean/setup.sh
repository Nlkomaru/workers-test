#!/usr/bin/env bash
# Install the toolchain for the Lean variant. Lasm (@lasm/cli, pinned) downloads its own
# Lean 4.35.0 and Emscripten into pnpm's store and ~/.cache/lasm on first use; no elan,
# emsdk or sudo needed. Idempotent: a second run reuses the cached packages.
set -euo pipefail
cd "$(dirname "$0")"
CI=1 pnpm dlx @lasm/cli@0.11.0 --version
