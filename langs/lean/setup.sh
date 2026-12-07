#!/usr/bin/env bash
# Toolchain for the Lean variant: @lasm/cli (a pinned devDependency, installed with the
# repo's pnpm deps) downloads its own Lean 4.35.0 and Emscripten as npm packages and keeps
# its build cache in ~/.cache/lasm. No elan, emsdk or sudo. Idempotent.
set -euo pipefail
cd "$(dirname "$0")"
pnpm exec lasm --version
