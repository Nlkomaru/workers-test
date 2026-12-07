# kotlin

Kotlin/Wasm (`wasmJs` target) worker implementing `../../SPEC.md` with the
[Ktor](https://github.com/ktorio/ktor) server framework (3.6.2), running on a small custom Ktor engine for Workers.

```kotlin
embeddedServer(Workers) {
    install(ContentNegotiation) { json() }
    routing {
        get("/hello") { call.respond(Hello("hello world")) }
        get("/dice") { ... call.request.queryParameters["sides"] ... call.respond(HttpStatusCode.BadRequest, ApiError(...)) }
        get("/time") { call.respondText(isoMillis(), ContentType.Text.Plain.withParameter("charset", "utf-8")) }
    }
}
```

| Job | Library |
| --- | --- |
| Routing, 404 / 405 | Ktor server routing (`ktor-server-core`): unmatched paths fall through to Ktor's default 404 |
| URL / query parsing | Ktor (`call.request.queryParameters`, backed by `io.ktor.http.Url`) |
| JSON | Ktor `ContentNegotiation` + `ktor-serialization-kotlinx-json` (kotlinx.serialization 1.13.0, `@Serializable` data classes) |
| RNG | stdlib `kotlin.random.Random(seed)`, seeded per request from `crypto.getRandomValues` (a `js()` import) |
| Clock / time format | stdlib `kotlin.time.Clock.System.now()` (backed by `new Date()`) and `Instant.toString()` (ISO-8601), padded to exactly 3 fraction digits (`toString` omits a zero fraction) |
| `sides` validation | hand-written digit check + range check |
| Workers `Request` / `Response` types | [kotlinx-browser](https://github.com/Kotlin/kotlinx-browser) 0.6.1 (`org.w3c.fetch`) |

## What was searched

- **Kotlin Workers SDK:** none exists.
- **Cloudflare bindings in kotlin-wrappers:** none.
- **Kotlin/Wasm worker examples** ([bashor/kotlin-worker-hello-world](https://github.com/bashor/kotlin-worker-hello-world),
  [air-tv/backend](https://github.com/air-tv/backend)): both use hand-written routing.
- **[ghostflyby/ktor-cloudflare-worker](https://github.com/ghostflyby/ktor-cloudflare-worker)** (1 star): the only
  Ktor-on-Workers engine found. It targets Kotlin/JS (not Wasm), needs `eval`/`require` monkey patches, and isn't
  published as a library.
- **Ktor 3.x:** publishes `ktor-server-core` and its plugins for `wasm-js` (not `wasm-wasi`), but ships no engine for Workers.
- So `src/wasmJsMain/kotlin/WorkersEngine.kt` is a small engine written for this repo.

## WorkersEngine (`WorkersEngine.kt`)

A generic Ktor `ApplicationEngine` with no app logic: `embeddedServer(Workers) { ... }`, then
`(server.engine as WorkersEngine).handle(request)` per `fetch`. About 160 lines of code.

- `WorkersEngine` extends `BaseApplicationEngine` (Ktor's default engine pipeline, fallback 404, error 500).
  `handle()` builds a call and runs `pipeline.execute(call)`.
- `WorkersRequest` (`BaseApplicationRequest`) maps the Workers `Request`: headers, URL/query parameters, method and a
  buffered body (`arrayBuffer()` for non-GET/HEAD).
- `WorkersResponse` (`BaseApplicationResponse`) records the status and headers. It takes the body from
  `respondFromBytes` or from a `ByteChannel` drained concurrently, then builds the Workers `Response`.
- Errors outside Ktor's pipeline are logged and answered with 500.
- Limitations: request and response bodies are buffered (no streaming), and there are no protocol upgrades or WebSockets.
- `Main.kt` exports `fetch(request): Promise<Response>` with `GlobalScope.promise { ... }` (kotlinx-coroutines). The
  server is created and started on the first request.

## Toolchain

- Kotlin Multiplatform Gradle plugin 2.5.0 (+ `plugin.serialization`)
- Ktor 3.6.2 (`ktor-server-core`, `ktor-server-content-negotiation`, `ktor-serialization-kotlinx-json`),
  kotlinx-serialization-json 1.13.0, kotlinx-browser 0.6.1
- Gradle 9.9.3 via the committed wrapper. Java: Temurin 25.0.5.1+2, pinned in `mise.toml`.
- Binaryen 133, downloaded by the Kotlin Gradle plugin for its own optimize step
- npm: `@js-joda/core` 3.2.0. kotlinx-datetime (pulled in by Ktor) imports it on wasmJs. The version matches
  kotlinx-datetime 0.8.0's `package.json`.

`setup.sh` runs `mise install java` and warms up the Gradle wrapper. Gradle downloads the rest into `~/.gradle`.

## Build

```sh
pnpm run build   # ./build.sh && cf build
```

`build.sh` runs `./gradlew wasmJsProductionExecutableCompileSync` (production mode, including Kotlin's binaryen pass) under
`nice -n 19 --max-workers=2`, assembles `dist/`, and runs `scripts/opt-wasm.sh`.

## Wiring

The JS entry (`glue/index.js`) is thin. It does `import mod from "./hello.wasm"`, and on the first request
`new WebAssembly.Instance(mod, importObject)` with the compiler-generated `hello.import-object.mjs` (unchanged).
It then forwards `fetch(request)` to the Kotlin export.

- The generated `hello.mjs` loader isn't used: it fetches/compiles the wasm itself. The module is compiled by
  Workers without compile options, so `wasm:js-string` comes from the generated JS polyfill, and the `'`
  string-constant imports come from the generated proxy.
- The generated `hello.js-builtins.mjs` compiles small GC helper modules from inline bytes at load time.
  `static-wasm-helpers.mjs` rewrites it at build time so each helper is a static `import ... from "./js-string-helper-N.wasm"`.
  workerd also accepted the inline compile locally, but production Workers block runtime wasm code generation.
- `nodejs_compat` is enabled in `cloudflare.config.ts`, because `EmbeddedServer.startSuspend()` on Ktor's web target calls
  `process.on("SIGTERM", ...)`.
- With `process` present, kotlinx-io's generated imports also `await import("node:fs" | "node:os" | "node:path" | "node:buffer")`;
  these resolve under `nodejs_compat`.

Workers' V8 supports Wasm GC, exception handling, tail calls and `WebAssembly.JSTag`, which the output needs.

## wasm-opt

Works with `WASM_OPT_FLAGS="--enable-gc --enable-reference-types --enable-exception-handling --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-tail-call"`.
Without `--enable-gc` it fails (`distinct rec groups would be identical after binary writing`), and Ktor's code
needs `--enable-tail-call`. Kotlin's own binaryen pass has already run, so the shared `-Oz` changes little
(814,914 B → 813,459 B).

## Size

- wasm ~815 KB raw / ~304 KB gzip: Ktor server core, coroutines, kotlinx-io, kotlinx.serialization and kotlinx-datetime.
- JS ~470 KB raw / ~69 KB gzip: mostly `@js-joda/core`, plus the generated import object and the `nodejs_compat` shims.

## Caveats

- The engine is written here, not published, and it uses Ktor engine APIs (`BaseApplicationEngine` etc.).
  Recheck it on Ktor upgrades.
- Bodies are buffered, so there is no streaming.
- Cold start instantiates an ~800 KB GC module and starts Ktor on the first request. `cf dev` doesn't show the
  production cold-start cost.
- `static-wasm-helpers.mjs` relies on the generated builtins file keeping its inline `new Uint8Array([...])` form.
- The first Gradle build takes a few minutes.
