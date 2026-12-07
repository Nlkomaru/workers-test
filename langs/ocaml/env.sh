# Shared toolchain environment for setup.sh / build.sh (sourced).
OCAML_VERSION=5.4.1
JSOO_VERSION=6.5.0
OPAM_SWITCH=workers-ocaml
export OPAMROOT="${OPAMROOT:-$HOME/.local/share/workers-test-opam}"
export OPAMYES=1 OPAMNODEPEXTS=1 OPAMCOLOR=never
# wasm_of_ocaml shells out to wasm-opt / wasm-merge / wasm-metadce (binaryen >= 119);
# use the repo's pinned binaryen (npm, version 132).
export PATH="$(cd ../.. && pwd)/node_modules/.bin:$PATH"
opam() { mise exec -- opam "$@"; }
