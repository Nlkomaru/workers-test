# java

Java on Cloudflare Workers with [bytebox](https://github.com/gmitch215/bytebox) 1.0.4. bytebox is a Workers SDK for Java built on TeaVM's WebAssembly GC backend. It provides a Gradle plugin, the `Worker` / `Request` / `Response` / `Env` API, generated JSON codecs, `java.time` and other retargeted JDK APIs, and a Workers-compatible loader (npm `@gmitch215/bytebox`).

## Toolchain

- Temurin JDK 25.0.5.1+2 and Gradle 9.9.3, pinned in `mise.toml`. `./setup.sh` installs them with `mise install`.
- Gradle plugin `dev.gmitch215.bytebox` 1.0.4 (Gradle Plugin Portal). It applies `java` and TeaVM 0.15.0 (`org.teavm`, the version bytebox pins) and adds `dev.gmitch215:bytebox-core:1.0.4`. Sources are compiled with `--release 21` because TeaVM 0.15.0 reads class files only up to Java 21.
- npm `@gmitch215/bytebox` 1.0.4 (devDependency) provides the loader and the request gate.
- No Gradle wrapper. `build.sh` runs `nice -n 19 mise exec -- gradle --max-workers=2 buildWorker`.

## Build

```sh
./setup.sh          # once per machine
pnpm run build      # build.sh (Gradle buildWorker + wasm-opt), then cf build
```

## How it is wired

- `src/main/java/hello/HelloWorker.java` implements bytebox's `Worker`. Gradle `buildWorker` writes `build/bytebox/worker/`:
  - the generated `src/index.ts`
  - TeaVM's `app.wasm-runtime.js`, with bytebox's patch
  - `app.wasmbin`
- `build.sh` copies the runtime JS and `index.ts` into `dist/` unchanged, apart from the module file name. The wasm is optimized and shipped as `dist/app.bin`, because Wrangler's default rules treat `*.bin` as a `Data` module. `cf` has no module-rule option. `cloudflare.config.ts` points at `./dist/index.ts`.
- The generated entry calls bytebox's `load()`. `load()` compiles the bytes with `new WebAssembly.Module(bytes, { builtins: ["js-string"] })` at module scope, which workerd allows during startup. The generated entry then runs every `fetch` through a gate around the Java handler. None of the JS is hand-written.
- This departs from the repo's "static `.wasm` import" rule, and the departure is required. TeaVM's output needs the JS String Builtins: `fromCharCodeArray` and `intoCharCodeArray` take WasmGC arrays, so JS cannot polyfill them. A `CompiledWasm` module imported statically is compiled without builtins, so bytebox has to compile the module itself.

## Which library does each job

| Job | Implementation |
| --- | --- |
| Routing | Java `switch` on bytebox `Request.path()` |
| Query parsing | bytebox `Request.query("sides", "6")`; `Integer.parseInt` plus a digit check and a range check |
| JSON | bytebox `@JSONType` records with build-time codecs: `Bytebox.json(value, Type.class)` and `JSON.stringify(...)`. A codec turns a record into a JS object, and the host's `JSON.stringify` writes the text. |
| RNG | `java.util.Random`, created per request. TeaVM seeds it from the host's `Math.random` (the `teavmMath` import). |
| Time | `java.time.Instant.now()` + `DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'")` in UTC. bytebox maps `java.time` to ThreeTen-Backport. |
| Response | `Bytebox.json(...)`, `Bytebox.response(body, status, headers)`, `Bytebox.status(404)` |

## What was searched

- GitHub: `gh search repos` for "teavm cloudflare", "teavm workers", "teavm wasm-gc" and "java cloudflare workers wasm". Maven Central and the Gradle Plugin Portal for bytebox and TeaVM.
- Results:
  - [gmitch215/bytebox](https://github.com/gmitch215/bytebox) (2 stars, last push 2026-11-28, MIT): the only Java Workers SDK found, and the one used here.
  - Drmedkit/mindustry-web-public is a TeaVM game, not a framework.
  - No Java web framework or router targets TeaVM WasmGC. The TeaVM 0.17.1 classlib has no `java.time`.
- TeaVM's own WasmGC loader (`wasm-gc-runtime.js` / `wasm-gc-module-runtime.js`, 0.17.1) does not work on Workers. `load()` compiles or fetches bytes, and `WebAssembly.compile` rejects a precompiled `Module`. Its JSO glue also uses `new Function`, which workerd refuses inside a request.

## wasm-opt

It works when the WasmGC and exception-handling feature flags are passed through `WASM_OPT_FLAGS`. Size goes from 560,437 to 491,493 bytes. `opt-wasm.sh` only looks at `*.wasm`, so `build.sh` runs it on a temporary `app.wasm` copy.

## Caveats

- Because the module ships as `app.bin` (a `Data` module), `scripts/measure.mjs` counts it as `other`: `wasmRaw` is 0 and the wasm is only in `totalRaw` / `totalGzip`.
- The wasm is large (~490 KB after wasm-opt). bytebox's own hello-world sample is about 26 KB, so most of the size comes from what this handler pulls in (probably `java.time` via ThreeTen-Backport; not measured).
- bytebox is young (1.0.x, a single maintainer). It pins TeaVM 0.15.0, not the latest 0.17.1.
- bytebox pins the clock between I/O, so `Instant.now()` is the time the invocation started.
