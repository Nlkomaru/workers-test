# Lean 4 (Lasm)

Lean 4 compiled to C and then to WebAssembly with Emscripten, using
[Lasm](https://github.com/Millillion/lasm) (`@lasm/cli` 0.11.0, run with
`pnpm dlx`, so it is not a devDependency).

## Toolchain

- `@lasm/cli` 0.11.0. It pins and downloads its own Lean 4.35.0
  (`@lasm/lean-*@4.35.0-lasm.2`) and Emscripten 6.0.9 (`@lasm/emscripten-linux-x64`)
  into pnpm's store, and keeps its build cache in `~/.cache/lasm` (about 2.8 GB after the
  first build). You do not need elan or emsdk.
- `setup.sh` warms the pnpm cache (`pnpm dlx @lasm/cli@0.11.0 --version`). The first build
  compiles Lean's stdlib for wasm and takes a few minutes; later builds reuse the cache.

## Build

```sh
pnpm run build        # ./build.sh && cf build
```

`build.sh` runs `lasm build Main.lean --target workers --output .lasm-out` (release
profile: single-threaded, JSPI, `MEMORY64=2`, mimalloc). It copies `worker.mjs` and
`lasm/` into `dist/`, writes `dist/index.js` (`export { default } from "./worker.mjs"`),
and runs `scripts/opt-wasm.sh`.

## Wiring

`worker.mjs` does `import wasmModule from './lasm/program.wasm'`, which is a static
`WebAssembly.Module`. It passes the module to Lasm's edge host (`edge-start.mjs`). The host
gives the Emscripten loader (`program.mjs`) an `instantiateWasm` hook that calls
`new WebAssembly.Instance(wasmModule, imports)`. Nothing is fetched or compiled from bytes.
Lean's `main` runs once per isolate and registers the handler with `Lasm.JS.exportDefault`.

## Which library does what (all inside wasm)

| Job | Implementation |
| --- | --- |
| Routing, query parsing | Hand-written Lean string code (`splitUrl`, `percentDecode`). Lean has no standard URL parser. The URL string comes from `Request.url` (Lasm.JS.Web). |
| JSON | `Lean.Json` (`Json.mkObj`, `compress`) |
| RNG | `IO.rand` (Lean's `StdGen`). It is reseeded on the first `/dice` request from `IO.getRandomBytes`, which uses WASI `random_get` and `crypto.getRandomValues`. Lean's own seed is drawn at module init, at global scope, where Workers give no entropy. |
| Time | `Std.Time.Timestamp.now` (WASI `clock_time_get`, `Date.now()`), formatted in UTC by `PlainDateTime.format "uuuu-MM-dd'T'HH:mm:ss.SSS'Z'"` |

## wasm-opt

Lasm already optimizes with Binaryen. It strips the `target_features` section, so plain
`wasm-opt -Oz` fails validation. With the features passed through `WASM_OPT_FLAGS`
(exception-handling, threads/atomics, bulk-memory(-opt), nontrapping-float-to-int,
sign-ext, mutable-globals, multivalue, reference-types, call-indirect-overlong), it works
and saves about 0.5%.

## Caveats

- Lasm pins Lean 4.35.0. The latest Lean release is 4.36.0.
- Upstream Lean ships no wasm toolchain. The `linux_wasm32` CI job is commented out in
  lean4's `ci.yml`, and releases contain no wasm artifact. Lasm builds its own wasm runtime
  (libleanrt, Init/Std/Lean, libuv stubs).
- The bundle includes Lasm's JS host (about 75 KB raw in total).
- The program needs JSPI (`WebAssembly.Suspending`), which workerd provides.
