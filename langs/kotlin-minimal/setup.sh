#!/usr/bin/env bash
# Install the pinned toolchain for the Kotlin/Wasm variant (idempotent).
# Java comes from ./mise.toml; Gradle 9.9.3 is pinned by the Gradle wrapper,
# which also fetches the Kotlin Gradle plugin, kotlinx.serialization and binaryen.
set -euo pipefail
cd "$(dirname "$0")"
mise trust --quiet .
mise install java
mise exec -- ./gradlew --quiet --version >/dev/null
