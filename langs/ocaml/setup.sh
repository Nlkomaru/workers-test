#!/usr/bin/env bash
# Install the pinned OCaml + wasm_of_ocaml toolchain (idempotent).
# opam comes from ./mise.toml; the switch lives in $OPAMROOT (user-local).
set -euo pipefail
cd "$(dirname "$0")"
source ./env.sh
mise trust --quiet .
mise install opam
[ -f "$OPAMROOT/config" ] || opam init --bare --disable-sandboxing -n
if ! opam switch list --short | grep -qx "$OPAM_SWITCH"; then
  nice -n 19 mise exec -- opam switch create "$OPAM_SWITCH" "ocaml-base-compiler.$OCAML_VERSION" --no-switch -j2
fi
nice -n 19 mise exec -- opam install --switch="$OPAM_SWITCH" -j2 \
  "wasm_of_ocaml-compiler.$JSOO_VERSION" "js_of_ocaml.$JSOO_VERSION" \
  dune.3.25.0 yojson.3.0.0 uri.4.4.0
