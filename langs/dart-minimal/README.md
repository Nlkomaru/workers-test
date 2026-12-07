# dart-minimal (bare dart:js_interop, WasmGC)

Same toolchain and wiring as [`../dart`](../dart/README.md) (Dart SDK 3.14.2 via `mise.toml`/`setup.sh`, `dart compile wasm -O4`, exported `CompiledApp`, `wasm:js-string` polyfill + `i16.wasm` helper), but without Aim / `package:web` (no pub dependencies).

- Build: `pnpm run build` (runs `build.sh`, then `cf build`).
- Dart `main()` sets `globalThis.__dartHandle(method, url)` via `dart:js_interop`; it returns `[status, contentType, body]` and `dist/index.js` only wraps that in a `Response`.

## Libraries per job (all inside wasm, stdlib only)

| Job | Library |
| --- | --- |
| Routing | `switch` on `Uri.parse(url).path` |
| Query parsing | `dart:core` `Uri.queryParameters` |
| JSON | `dart:convert` `jsonEncode` |
| RNG | `dart:math` `Random.secure()` (host `crypto.getRandomValues`), created lazily |
| Time | `DateTime.now().toUtc().toIso8601String()` |

## wasm-opt

Same flags as `../dart`; `main.wasm` 70694 → 69967 bytes.

## Caveats

- Still ~70 KB: `Uri`, `RegExp`, `jsonEncode`, `DateTime` and the Dart core runtime are the bulk. A hello-world-only build of this design was ~25 KB.
- See `../dart` for the js-string polyfill caveat.
