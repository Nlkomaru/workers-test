# ocaml

OCaml compiled to WasmGC with [wasm_of_ocaml](https://github.com/ocsigen/js_of_ocaml) (part of js_of_ocaml).
There is no Workers SDK for OCaml; this is a bare executable with a generated loader wrapped by a small glue script.

## Toolchain

- opam 2.6.1 (static binary, pinned in `mise.toml`)
- OCaml 5.4.1 (`ocaml-base-compiler`), in the opam switch `workers-ocaml` under
  `$OPAMROOT` (default `~/.local/share/workers-test-opam`, see `env.sh`)
- wasm_of_ocaml-compiler / js_of_ocaml 6.5.0, dune 3.25.0, yojson 3.0.0, uri 4.4.0 (+ angstrom 0.16.1, bigstringaf 0.10.0)
- binaryen: the repo's `node_modules/.bin` (binaryen 132) is put on `PATH`; wasm_of_ocaml needs `wasm-opt`,
  `wasm-merge` and `wasm-metadce` (>= 119)

`setup.sh` installs opam via mise, runs `opam init` (sandboxing disabled, no depexts) and creates the switch
(`nice -n 19`, `-j2`). Compiling OCaml takes a few minutes the first time; later runs do nothing.

## What does each job

| Job | Library |
| --- | --- |
| Routing / query parsing | `uri` (`Uri.of_string`, `Uri.path`, `Uri.get_query_param`) |
| JSON | `yojson` (`Yojson.Safe.to_string`) |
| RNG | `Stdlib.Random.State.make_self_init` (seed from `crypto.getRandomValues` via the wasm_of_ocaml runtime), created lazily on first `/dice` |
| Time | `Unix.gettimeofday` (`Date.now()`) + `Unix.gmtime` + `Printf.sprintf` |

`sides` validation (digits only, `1..=1000000`) is a few lines of OCaml on top of `int_of_string`.

## Build

```sh
./setup.sh       # once
pnpm run build   # ./build.sh && cf build
```

`build.sh` runs `dune build --profile release ./src/hello.bc.wasm.js` (wasm_of_ocaml runs its own binaryen
passes in release mode), copies the single `hello.bc.wasm.assets/code-*.wasm` to `dist/hello.wasm`, generates
`dist/index.js` and runs `scripts/opt-wasm.sh` with an explicit feature list (gc, reference-types,
exception-handling, tail-call, ...).

## Wiring

The generated `hello.bc.wasm.js` loader fetches `<name>.wasm` and calls `WebAssembly.instantiateStreaming(..., {builtins: ["js-string", ...], importedStringConstants: "str"})`.
`glue/gen-entry.mjs` pastes the loader unchanged inside a `load()` function in which:

- `fetch` returns the statically imported `WebAssembly.Module` (`import mod from "./hello.wasm"`),
- `WebAssembly.instantiateStreaming` is replaced by `new WebAssembly.Instance(mod, imports)` (no compile options,
  so the loader's own `wasm:js-string` polyfills and the `str` proxy satisfy those imports),
- `globalThis` is a proxy that hides `process` (workerd has one, which would make the loader take its Node
  `fs` path) and `addEventListener`.

The only textual change is `return` before the loader IIFE so its promise can be awaited. `load()` runs on the
first request. OCaml registers `globalThis.__ocamlHandle(method, url)` returning `[status, contentType, body]`;
the glue wraps that in a `Response`.

## wasm-opt

Works with explicit feature flags: 111,876 B -> 107,523 B. `--all-features` must not be used: it lets wasm-opt
emit `exact` heap types (custom descriptors), which workerd rejects.

## Caveats

- `uri` depends on `angstrom` -> `bigstringaf`, which has JS stubs but no Wasm stubs. `src/bigstringaf_stubs.wat`
  aliases the two needed primitives to the runtime's `caml_bigstring_blit_*` (same signatures).
- The loader is minified generated code; the glue relies on its shape (one `(x=>async ` IIFE, free `fetch` /
  `WebAssembly` / `globalThis` references) and fails the build if the IIFE is not found.
- The JS loader/runtime glue (~17 KB before bundling) is a large part of the total.
