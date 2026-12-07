#!/usr/bin/env bash
# Install the MoonBit toolchain into ~/.local/share/moonbit/<version> (no-op if present).
# Only the latest release can be downloaded, so a fresh install gets "latest";
# build.sh prints a warning when it differs from the pinned version.
set -euo pipefail
MOON_VERSION=0.1.20261126
export MOON_HOME="$HOME/.local/share/moonbit/$MOON_VERSION"
if [ -x "$MOON_HOME/bin/moon" ]; then exit 0; fi
curl -fsSL https://cli.moonbitlang.com/install/unix.sh | SHELL=/bin/sh bash -s latest
