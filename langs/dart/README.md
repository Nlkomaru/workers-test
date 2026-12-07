# dart (Aim / aim_workers, WasmGC)

- Toolchain: Dart SDK 3.14.2 (pinned in `mise.toml`, installed by `setup.sh` via `mise install dart`), `dart compile wasm -O4` (dart2wasm, WasmGC + JS interop).
- SDK: [`aim_workers` 0.4.0](https://pub.dev/packages/aim_workers) (repo <https://github.com/dart-forge/aim>), the Cloudflare workerd adapter for the Aim web framework. Deps pinned by `pubspec.lock` (`aim_core`/`aim_edge` 0.4.0, `web` 1.1.2).
- Build: `pnpm run build` (runs `build.sh`, then `cf build`). Setup on a fresh machine: `./setup.sh`.

## Libraries per job (all inside wasm)

| Job | Library |
| --- | --- |
| Routing, query parsing | Aim router (`app.get`), `c.query` (backed by `dart:core` `Uri`) |
| JSON | `c.json` → `dart:convert` `jsonEncode` |
| RNG | `dart:math` `Random.secure()` (host `crypto.getRandomValues`), created lazily on first `/dice` |
| Time | `DateTime.now().toUtc().toIso8601String()` (ms precision on dart2wasm) |

## Wiring

`dart compile wasm` emits `main.wasm` + `main.mjs` (the `CompiledApp` loader). `build.sh` patches `class CompiledApp` to be exported (the same patch aim's CLI applies) and drops `main.support.js`. `dist/index.js` (from `src/index.js`, adapted from aim's `examples/workers-sample/src/index.mjs`) statically imports `main.wasm` as a `WebAssembly.Module`, calls `new CompiledApp(mod).instantiate(...)` and `invokeMain()` lazily on the first request; Dart `main()` calls `app.serveWorkers()`, which registers `globalThis.__aimFetch(request, env, ctx)`, and every fetch is forwarded to it.

The aim sample as published does not work on workerd: it passes `{builtins: ["js-string"]}` to `CompiledApp`, but that option only takes effect at `WebAssembly.compile` time, and workerd compiles statically imported modules without it, so instantiation fails with `Import "wasm:js-string": module is not an object or function`. The entry therefore supplies a small JS polyfill for the 7 imported `wasm:js-string` functions. `fromCharCodeArray` needs to read a WasmGC `(array (mut i16))`, which JS cannot do, so a 47-byte helper module `i16.wasm` (from `src/i16.wat`, assembled with binaryen `wasm-as`, also statically imported) exports `get(array, i)`. The i16 array type is a singleton rec group in both modules, so the cross-module cast succeeds. String constants (`importedStringConstants`) are already satisfied by dart2wasm's own `""` Proxy import.

## wasm-opt

Works with the shared policy plus `WASM_OPT_FLAGS` enabling dart2wasm's feature set (`gc`, `reference-types`, `exception-handling`, `multivalue`, `nontrapping-float-to-int`, `sign-ext`, `bulk-memory`, `simd`). Without `--enable-gc` it fails ("distinct rec groups would be identical"). Gain is small since `-O4` already runs binaryen: `main.wasm` 104449 → 103415 bytes.

## Caveats

- The js-string polyfill is slower than real builtins (per-char loop in `fromCharCodeArray`).
- `main.mjs` (~12 KB) is the stock dart2wasm loader and dominates the JS size.
- Source maps disabled (`--no-source-maps`).
