#!/usr/bin/env bash
# Install the pinned JDK and Gradle (from ./mise.toml). No-op when already installed.
# TeaVM itself is fetched by Gradle (plugin org.teavm 0.17.1) on first build.
set -euo pipefail
cd "$(dirname "$0")"
mise trust --quiet mise.toml
mise install java gradle
mise exec -- java -version
mise exec -- gradle --version
