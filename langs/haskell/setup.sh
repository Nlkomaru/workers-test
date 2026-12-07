#!/usr/bin/env bash
# Install the pinned GHC wasm toolchain (ghc-wasm-meta, FLAVOUR 9.14) into
# ~/.local/share/ghc-wasm-meta-<rev>. No-op when already installed.
# Needs curl, jq, unzip, zstd (present on ubuntu-latest).
set -euo pipefail
cd "$(dirname "$0")"
REV=6900cbe85411a6ee8a0b39b6696f224356b1f134
PREFIX="$HOME/.local/share/ghc-wasm-meta-${REV:0:7}"
if [[ -x "$PREFIX/wasm32-wasi-cabal/bin/wasm32-wasi-cabal" && -x "$PREFIX/wasm32-wasi-ghc/bin/wasm32-wasi-ghc" ]]; then
  echo "ghc-wasm-meta already installed in $PREFIX"
  exit 0
fi
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
git clone --quiet https://gitlab.haskell.org/haskell-wasm/ghc-wasm-meta.git "$work/meta"
git -C "$work/meta" checkout --quiet "$REV"
# ghc-wasm-meta's setup.sh wipes and repopulates $PREFIX.
FLAVOUR=9.14 PREFIX="$PREFIX" "$work/meta/setup.sh"
