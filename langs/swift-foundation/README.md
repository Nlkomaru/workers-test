# swift-foundation (full Swift + FoundationEssentials)

Same toolchain and setup as `../swift` (Swift 6.4.2 official `ubuntu24.04` tarball + the Swift 6.4.2
wasm SDK bundle; `setup.sh`/`env.sh` are identical), but built with the non-Embedded SDK
`swift-6.4.2-RELEASE_wasm` (`wasm32-unknown-wasip1`, full stdlib, static linking) so the standard
Foundation APIs are available. Data point for how large "normal" Swift is on Workers.

## Build

```sh
./setup.sh        # once
pnpm run build    # build.sh (swift build -c release -Osize, reactor) + cf build
```

`SWIFT_WRAPPER` works as in `../swift` (only for hosts that cannot run the Ubuntu tarball).

## Wiring

- WASI reactor (`-mexec-model=reactor`) exporting `alloc`, `handle`, `body_ptr/len`, `type_ptr/len`
  via `@_expose(wasm)`; same request/response protocol as `../swift`.
- `src/index.js` statically imports `hello.wasm` and instantiates lazily. Minimal hand-written WASI:
  `random_get` → `crypto.getRandomValues`, `clock_time_get`/`clock_res_get` → `Date.now()`, empty
  args/env, `fd_prestat_get` → EBADF (no preopens), `proc_exit` throws, every other import → ENOSYS.

## Who does what

| Job | Implementation |
| --- | --- |
| Routing / query parsing | `FoundationEssentials.URLComponents` (`path`, `queryItems`) |
| JSON | `FoundationEssentials.JSONEncoder` on `Encodable` structs |
| RNG | stdlib `Int.random(in:)` → `SystemRandomNumberGenerator` → WASI `random_get` |
| Time | `Date.ISO8601FormatStyle(includingFractionalSeconds: true, timeZone: .gmt)` |

Only `FoundationEssentials` is imported (no `Foundation`/ICU).

## wasm-opt

Works with the shared policy: 16,804,976 → 7,801,547 bytes (takes ~2.5 min).

## Caveats

- Measured bundle: 2,908,838 bytes gzip. Verified with `cf dev` only; a Free-plan deploy (3 MB
  compressed limit) is borderline and untested.
- Same apt prerequisites as `../swift` (see its README).
