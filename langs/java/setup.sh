#!/usr/bin/env bash
# Install the pinned JDK and Gradle (from ./mise.toml). No-op when already installed.
# bytebox and TeaVM are fetched by Gradle (plugin dev.gmitch215.bytebox 1.0.4) on first build.
set -euo pipefail
cd "$(dirname "$0")"
mise trust --quiet mise.toml
mise install java gradle
mise exec -- java -version
mise exec -- gradle --version
