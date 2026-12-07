# java

Java compiled with [TeaVM](https://github.com/konsoletyper/teavm)'s WebAssembly GC backend, with a hand-written JS loader.

## Toolchain

- TeaVM 0.17.1 (Gradle plugin `org.teavm`, target `wasmGC`, `AGGRESSIVE` optimization, obfuscated)
- Temurin JDK 25.0.5.1+2 and Gradle 9.9.3, pinned in `mise.toml` (`./setup.sh` installs them with `mise install`)
- No Gradle wrapper. `build.sh` runs `mise exec -- gradle generateWasmGC`. Gradle downloads TeaVM on the first build.

## Build

```sh
./setup.sh          # once per machine
pnpm run build      # build.sh (Gradle + wasm-opt), then cf build
```

## How it is wired

- `src/main/java/hello/Main.java` has one `@JSExport static String handle(String method, String url)`. It returns `"status\ncontent-type\nbody"`, and the glue splits that into a `Response`.
- `js/index.js` (copied to `dist/index.js`) imports `hello.wasm` statically. It instantiates the module lazily on the first request and passes the imports TeaVM's runtime would normally provide:
  - `env.memory` and `teavmMemory.*`, sized from the module's `teavm.memoryRequirements` custom section
  - `wasm:js-string` polyfills: a statically imported module is compiled without the js-string builtins, so `stringBuiltinsSupported` returns 0
  - `teavmDate.currentTimeMillis`, set to `Date.now`
  - `teavmMath`, set to `Math` (the source of `Math.random`)
  - eval-free versions of the JSO helpers that the `@JSExport` class registration and the String conversion use
  - every other declared import is a stub that throws
- TeaVM's own `wasm-gc-runtime.js` cannot be used on Workers. It compiles the module from bytes or fetches it, and it builds the JSO helpers (`createFunctionN`, `callFunctionN`, `defineFunction`, `callMethodN`) with `new Function`. Workers forbid all of these. [gmitch215/bytebox](https://github.com/gmitch215/bytebox) uses a custom loader for the same reason.

## Which library does each job

| Job | Implementation |
| --- | --- |
| Routing | Java `switch` on `java.net.URI.getPath()` |
| Query parsing | `java.net.URI.getRawQuery()` + `java.net.URLDecoder`; `Integer.parseInt` plus a digit check and a range check |
| JSON | Hand-written. The JDK has no JSON API, and the common libraries (Jackson, Gson) depend on reflection, which TeaVM barely supports. |
| RNG | `java.util.Random`. TeaVM seeds it from `Math.random()` through the `teavmMath.random` host import. A new instance is made per request. |
| Time | `System.currentTimeMillis()` (host `Date.now()`), formatted by hand with the civil-from-days algorithm. TeaVM's classlib has no `java.time`. `SimpleDateFormat` + `TimeZone` work but make the wasm grow from 78 KB to 468 KB, so they are not used. |

## wasm-opt

It works. Because TeaVM writes no `target_features` section, `build.sh` passes `--enable-gc --enable-reference-types --enable-exception-handling ...` through `WASM_OPT_FLAGS`. Without these flags wasm-opt fails with "distinct rec groups would be identical". Size goes from 78,445 to 64,137 bytes. The `teavm.memoryRequirements` custom section survives the optimization.

## Caveats

- The module needs WasmGC and the exception-handling proposal (`teavm.javaException` tag). workerd supports both.
- The loader depends on TeaVM's internal import names (`teavmJso.*`, `teavmMemory.*`), which can change between TeaVM releases. Pin TeaVM and re-check the import list after upgrading.
