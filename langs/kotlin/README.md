# kotlin

Kotlin/Wasm (`wasmJs` target) worker implementing `../../SPEC.md` (`/hello`, `/dice?sides=N`, `/time`, 404).

| Job | Library |
| --- | --- |
| URL / query parsing | [ktor-http](https://github.com/ktorio/ktor) 3.6.2 (`io.ktor.http.Url`, `parameters["sides"]`) |
| JSON | [kotlinx.serialization](https://github.com/Kotlin/kotlinx.serialization) 1.13.0 (`Json.encodeToString` on `@Serializable` data classes) |
| RNG | stdlib `kotlin.random.Random(seed)`, seeded per request from `crypto.getRandomValues` (a `js()` import) |
| Clock / time format | stdlib `kotlin.time.Clock.System.now()` (backed by `new Date()` via the generated import object) and `Instant.toString()` (ISO-8601), padded to exactly 3 fraction digits |
| Routing, `sides` validation | hand-written `when` on the path, digit check + range check |

kotlinx-datetime 0.8.0 was tried for the time format, but its wasmJs build imports the npm package `@js-joda/core`.
It was dropped because this repo can't add npm packages. The stdlib `Instant.toString()` omits a zero fraction,
so the code pads it.

## Toolchain

- Kotlin Multiplatform Gradle plugin 2.5.0 (+ `plugin.serialization` 2.5.0)
- kotlinx-serialization-json 1.13.0, ktor-http 3.6.2
- Gradle 9.9.3 via the committed Gradle wrapper
- Java: Temurin 25.0.5.1+2 pinned in `mise.toml`
- Binaryen 133, downloaded by the Kotlin Gradle plugin (`kotlinWasmBinaryenSetup`) for its own optimize step

`setup.sh` runs `mise install java` and warms up the Gradle wrapper. Gradle downloads the plugin, libraries and binaryen into `~/.gradle`.

## SDK / approach

There is no maintained Workers SDK for Kotlin/Wasm. This variant is a bare `wasmJs` executable with hand-written glue,
similar to [bashor/kotlin-worker-hello-world](https://github.com/bashor/kotlin-worker-hello-world).
Kotlin exports `handle(method, url)`, which returns a plain JS object `{ status, type, body }`.
The JS glue passes `request.method` / `request.url` in and builds the `Response`.

## Build

```sh
pnpm run build   # ./build.sh && cf build
```

`build.sh` runs `./gradlew wasmJsProductionExecutableCompileSync`, which compiles in production mode and includes Kotlin's
binaryen optimize step. It then copies the `optimized/` output into `dist/`, adds the glue and runs `scripts/opt-wasm.sh`.

## Wiring

The generated `hello.mjs` loader can't be used on Workers because it fetches/compiles `hello.wasm` itself and passes
`{ builtins: ['js-string'], importedStringConstants: "'" }` as compile options. Instead:

- `dist/index.js` (from `glue/index.js`) does `import mod from "./hello.wasm"` and, lazily on the first request,
  `new WebAssembly.Instance(mod, importObject)` with the compiler-generated `hello.import-object.mjs` (used unchanged).
- The module is compiled by Workers without compile options, so `wasm:js-string` imports are satisfied by the JS
  polyfill and the `'` string-constant globals are filled by the generated `StringConstantsProxy`.
- The generated `hello.js-builtins.mjs` compiles a small GC helper (`a16_get`, reads an `(array i16)`) from inline bytes
  at load time. It is replaced by `glue/hello.js-builtins.mjs`, which imports the same helper statically as
  `js-string-helper.wasm` (51 B). `extract-helper.mjs` pulls those bytes out of the generated file at build time.
  Local workerd accepted the inline compile, but production Workers block runtime wasm code generation, so the static
  import is the safe choice.

Workers' V8 supports Wasm GC, exception handling, tail calls and `WebAssembly.JSTag`, which the output needs.

## wasm-opt

Works with `WASM_OPT_FLAGS="--enable-gc --enable-reference-types --enable-exception-handling --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-tail-call"`.
Without `--enable-gc` it fails (`distinct rec groups would be identical after binary writing`). The ktor code
emits `return_call`, so it also needs `--enable-tail-call`. The output already went through Kotlin's own binaryen pass,
so the shared `-Oz` gains almost nothing. In the hello-world version it made the file slightly bigger
(80,928 B → 81,272 B).

## Size notes

- The wasm is ~151 KB. In the earlier hello-world-only version, kotlinx.serialization alone was ~81 KB
  (against 184 B without it), so ktor-http's `Url` / `Parameters` add roughly another 70 KB. The hand-written
  `../kotlin-minimal` is ~15 KB.
- About 10 KB of JS is the generated import object plus the glue.

## Caveats

- The first Gradle build takes a few minutes (it downloads dependencies and binaryen). `build.sh` runs Gradle with
  `nice -n 19` and `--max-workers=2`.
- `extract-helper.mjs` relies on the generated `hello.js-builtins.mjs` keeping its inline `new Uint8Array([...])`.
  Recheck it when upgrading Kotlin.
