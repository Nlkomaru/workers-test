# kotlin

Kotlin/Wasm (`wasmJs` target) worker. The body is built with
[kotlinx.serialization](https://github.com/Kotlin/kotlinx.serialization) (`Json.encodeToString` on a `@Serializable data class`).

## Toolchain

- Kotlin Multiplatform Gradle plugin 2.5.0 (+ `plugin.serialization` 2.5.0)
- kotlinx-serialization-json 1.13.0
- Gradle 9.9.3 via the committed Gradle wrapper
- Java: Temurin 25.0.5.1+2 pinned in `mise.toml`
- Binaryen 133, downloaded by the Kotlin Gradle plugin (`kotlinWasmBinaryenSetup`) for its own optimize step

`setup.sh` runs `mise install java` and warms up the Gradle wrapper. Gradle downloads the plugin, libraries and binaryen into `~/.gradle`.

## SDK / approach

There is no maintained Workers SDK for Kotlin/Wasm. This variant is a bare `wasmJs` executable with hand-written glue,
similar to [bashor/kotlin-worker-hello-world](https://github.com/bashor/kotlin-worker-hello-world).
Kotlin exports `body(): String`, and the JS glue wraps it in a `Response`.

## Build

```sh
pnpm run build   # ./build.sh && cf build
```

`build.sh` runs `./gradlew wasmJsProductionExecutableCompileSync`, which compiles in production mode and includes Kotlin's
binaryen optimize step. It then copies the `optimized/` output into `dist/`, adds the glue and runs `scripts/opt-wasm.sh`.

## Wiring

The generated `hello.mjs` loader can't be used on Workers because it fetches/compiles `hello.wasm` itself and passes
`{ builtins: ['js-string'], importedStringConstants: "'" }` as compile options. Instead:

- `dist/index.js` (from `glue/index.js`) does `import mod from "./hello.wasm"` and
  `new WebAssembly.Instance(mod, importObject)` with the compiler-generated `hello.import-object.mjs` (used unchanged).
- The module is compiled by Workers without compile options, so `wasm:js-string` imports are satisfied by the JS
  polyfill and the `'` string-constant globals are filled by the generated `StringConstantsProxy`.
- The generated `hello.js-builtins.mjs` compiles a small GC helper (`a16_get`, reads an `(array i16)`) from inline bytes
  at load time. It is replaced by `glue/hello.js-builtins.mjs`, which imports the same helper statically as
  `js-string-helper.wasm` (51 B). `extract-helper.mjs` pulls those bytes out of the generated file at build time.
  Local workerd accepted the inline compile, but production Workers block runtime wasm code generation, so the static
  import is the safe choice.

Workers' V8 supports Wasm GC, exception handling and `WebAssembly.JSTag`, which the output needs.

## wasm-opt

Works with `WASM_OPT_FLAGS="--enable-gc --enable-reference-types --enable-exception-handling --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext"`.
Without `--enable-gc` it fails (`distinct rec groups would be identical after binary writing`).
The output already went through Kotlin's own binaryen pass, so the shared `-Oz` adds no gain: 80,928 B → 81,272 B (+344 B).

## Size notes

- Nearly all of the ~81 KB wasm is kotlinx.serialization (serializer descriptors, the `Json` configuration and the
  streaming encoder). Without it the module is 184 B (144 B after wasm-opt); see `../kotlin-minimal`.
- About 8 KB of JS is the generated import object plus the glue.

## Caveats

- The first Gradle build takes a few minutes (it downloads dependencies and binaryen).
- `extract-helper.mjs` relies on the generated `hello.js-builtins.mjs` keeping its inline `new Uint8Array([...])`.
  Recheck it when upgrading Kotlin.
