# Lean 4 (Lasm, `fetch` template style)

The worker is written in pure Lean against the web's own `Request` and `Response`
(`Lasm.JS.Web`, generated from WebIDL). It is published with `Lasm.JS.exportDefault`, the way
Lasm's `fetch` template does it (`npm create @lasm@latest app -- --template fetch --deploy workers`).
Lasm compiles Lean to C and then to WebAssembly with Emscripten.

- Framework/SDK: [Lasm](https://github.com/Millillion/lasm), `@lasm/cli` 0.11.0
  (pinned devDependency; about 113 stars, pushed 2026-12-05). It is the only maintained
  way to run Lean on Workers that I found.
- What I searched: `gh search repos` for lean4 wasm/emscripten/http/web framework/
  cloudflare workers. I found no Lean web framework that targets Workers. Other
  Lean-to-wasm tools are experimental or for Node only:
  [T-Brick/lean2wasm](https://github.com/T-Brick/lean2wasm),
  [tamuratak/lean4-skills](https://github.com/tamuratak/lean4-skills) (lean4-to-wasm).
  Upstream Lean ships no wasm toolchain: the `linux_wasm32` job is commented out in
  lean4's `ci.yml`, and releases have no wasm artifact.

## Toolchain

`@lasm/cli` 0.11.0 downloads its own Lean 4.35.0 (`@lasm/lean-*@4.35.0-lasm.2`) and
Emscripten 6.0.9 as npm packages. It keeps its build cache in `~/.cache/lasm` (about 2.8 GB).
You do not need elan or emsdk. `setup.sh` only checks that `lasm` runs. The first build
compiles the Lean stdlib for wasm and takes a few minutes; later builds reuse the cache.

## Build

```sh
pnpm run build   # ./build.sh && cf build
```

`build.sh` runs `lasm build Main.lean --target workers --output dist` (release profile:
single-threaded, JSPI, `MEMORY64=2`, mimalloc), then `scripts/opt-wasm.sh`.

## Wiring

The entry is Lasm's generated `dist/worker.mjs`, so `cloudflare.config.ts` points there
instead of `dist/index.js`. It does `import wasmModule from './lasm/program.wasm'`, a static
`WebAssembly.Module`, and passes it to Lasm's edge host. The host gives the Emscripten
loader (`lasm/program.mjs`) an `instantiateWasm` hook that calls
`new WebAssembly.Instance(wasmModule, imports)`. Nothing is fetched or compiled from bytes.
Lean's `main` runs once per isolate and registers `Handler.handle`.

## Which library does what (all in Lean)

| Job | Implementation |
| --- | --- |
| Request/Response | `Lasm.JS.Web.Fetch` (`Request.url`, `Request.method`, `Response.new`) |
| Routing, query | `Lasm.JS.Web.Url` (`URL.new`, `URL.pathname`, `URLSearchParams.get`) and a Lean `match` |
| JSON | `Lean.Json` (`Json.mkObj`, `compress`) |
| RNG | `IO.rand` (Lean's `StdGen`), reseeded on the first `/dice` request from `IO.getRandomBytes` (WASI `random_get`, which uses `crypto.getRandomValues`). Lean seeds it at module init, which runs at global scope where Workers give no entropy. |
| Time | `Std.Time.Timestamp.now` (WASI `clock_time_get`, which uses `Date.now()`), formatted in UTC by `PlainDateTime.format "uuuu-MM-dd'T'HH:mm:ss.SSS'Z'"` |

## wasm-opt

Lasm already optimizes with Binaryen. It strips the `target_features` section, so plain
`wasm-opt -Oz` fails validation. With the features passed through `WASM_OPT_FLAGS`
(exception-handling, threads, bulk-memory(-opt), nontrapping-float-to-int, sign-ext,
mutable-globals, multivalue, reference-types, call-indirect-overlong), it works and saves
about 0.5%.

## Caveats

- Lasm pins Lean 4.35.0. The latest Lean release is 4.36.0.
- The `URL` and `URLSearchParams` bindings call the JS host's parser, through Lasm's
  generated bindings.
- The bundle includes Lasm's JS host (about 75 KB raw).
- The program needs JSPI (`WebAssembly.Suspending`), which workerd provides.
