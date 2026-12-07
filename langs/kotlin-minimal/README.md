# kotlin-minimal

Bare Kotlin/Wasm variant of `../kotlin` implementing `../../SPEC.md` without extra libraries (no ktor-http and no
kotlinx.serialization).

| Job | How |
| --- | --- |
| URL / query parsing, routing | hand-written (scan for path after the authority, split the query on `&` / `=`) |
| JSON | hand-written string templates (Kotlin's standard library has no JSON) |
| RNG | stdlib `kotlin.random.Random(seed)`, seeded per request from `crypto.getRandomValues` (a `js()` import) |
| Clock | stdlib `kotlin.time.Clock.System.now()` (backed by `new Date()` via the generated import object) |
| Time format | hand-written civil-from-days conversion to `YYYY-MM-DDTHH:MM:SS.sssZ` |

Toolchain, build (`pnpm run build`), setup (`setup.sh`), glue (`handle(method, url)` → `{ status, type, body }`,
lazy instantiation) and wasm-opt flags are the same as `../kotlin`; see its README.

The wasm is ~15 KB, plus the 51 B `js-string-helper.wasm` and ~6.5 KB of JS (generated import object + glue).
