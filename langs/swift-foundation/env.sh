# Shared toolchain location for setup.sh / build.sh (sourced, not executed).
SWIFT_VERSION=6.4.2
SWIFT_TAG="swift-${SWIFT_VERSION}-RELEASE"
SWIFT_PLATFORM=ubuntu24.04
SWIFT_TARBALL_SHA256=2e9ebec040ad459dd89a6d093a02d8314939135104850fae4d5c0f174fb3ba8c
WASM_SDK_SHA256=83baca83553f8c443cda7b84800912e6e709c3acd2e7ebf277794ca5836c0da5
SWIFT_WASM_HOME="${SWIFT_WASM_HOME:-$HOME/.local/share/swift-wasm}"
SWIFT_BIN="$SWIFT_WASM_HOME/$SWIFT_TAG-$SWIFT_PLATFORM/usr/bin"
# Run a toolchain command with the pinned swift first on PATH. SWIFT_WRAPPER is an
# optional command prefix for hosts that cannot run the Ubuntu tarball natively
# (e.g. NixOS: a docker wrapper with the same paths); CI leaves it unset.
swiftc_env() {
  if [ -n "${SWIFT_WRAPPER:-}" ]; then
    $SWIFT_WRAPPER /usr/bin/env PATH="$SWIFT_BIN:/usr/local/bin:/usr/bin:/bin" "$@"
  else
    PATH="$SWIFT_BIN:$PATH" "$@"
  fi
}
