#!/usr/bin/env bash
# Install the pinned Dart SDK from ./mise.toml and fetch pub packages. Idempotent.
set -euo pipefail
cd "$(dirname "$0")"
command -v mise >/dev/null || { echo "mise is required" >&2; exit 1; }
mise trust --quiet ./mise.toml
mise install dart
mise exec -- dart pub get --enforce-lockfile
