#!/usr/bin/env bash
# Install the pinned Swift toolchain (official tarball) and the Swift wasm SDK
# (which contains both the full and the Embedded wasip1 SDKs) user-locally.
# Idempotent: does nothing when both are already installed.
set -euo pipefail
cd "$(dirname "$0")"
. ./env.sh
if [ ! -x "$SWIFT_BIN/swift" ]; then
  mkdir -p "$SWIFT_WASM_HOME"
  tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
  url="https://download.swift.org/swift-${SWIFT_VERSION}-release/${SWIFT_PLATFORM//./}/${SWIFT_TAG}/${SWIFT_TAG}-${SWIFT_PLATFORM}.tar.gz"
  curl -fsSL "$url" -o "$tmp/swift.tar.gz"
  echo "$SWIFT_TARBALL_SHA256  $tmp/swift.tar.gz" | sha256sum -c -
  tar xzf "$tmp/swift.tar.gz" -C "$SWIFT_WASM_HOME"
fi
if ! swiftc_env swift sdk list 2>/dev/null | grep -qx "${SWIFT_TAG}_wasm-embedded"; then
  swiftc_env swift sdk install \
    "https://download.swift.org/swift-${SWIFT_VERSION}-release/wasm-sdk/${SWIFT_TAG}/${SWIFT_TAG}_wasm.artifactbundle.tar.gz" \
    --checksum "$WASM_SDK_SHA256"
fi
swiftc_env swift --version
