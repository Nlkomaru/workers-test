# swift (Embedded Swift)

Toolchain: Swift 6.4.2 (official `ubuntu24.04` tarball) + the Swift 6.4.2 wasm SDK bundle
(`swift-6.4.2-RELEASE_wasm-embedded`, target `wasm32-unknown-wasip1`). `setup.sh` installs both
user-locally (`$SWIFT_WASM_HOME`, default `~/.local/share/swift-wasm`; SDK via `swift sdk install`
with a pinned checksum). Pins live in `env.sh`.

Lead: [elementary-swift/example-cloudflare-worker](https://github.com/elementary-swift/example-cloudflare-worker)
(Embedded Swift + JavaScriptKit/BridgeJS, built by `@elementary-swift/vite-plugin-swift-wasm`, WASI via
`@bjorn3/browser_wasi_shim`). Those are npm packages, so this variant drives `swift build` directly and
uses plain wasm exports with hand-written glue instead of JavaScriptKit.

## Build

```sh
./setup.sh        # once
pnpm run build    # build.sh (swift build -c release -Osize, reactor) + cf build
```

`setup.sh` assumes the Swift apt prerequisites of Ubuntu 24.04 are present (preinstalled on GitHub's
`ubuntu-24.04` runner): binutils, libc6-dev, libgcc-13-dev, libstdc++-13-dev, libcurl4-openssl-dev,
libxml2-dev, libncurses-dev, libedit2, libsqlite3-0, libz3-dev, zlib1g-dev, git, curl.

On hosts that cannot run the Ubuntu tarball (e.g. NixOS) set `SWIFT_WRAPPER` to a command prefix
that runs the toolchain in an Ubuntu container with the same paths; CI leaves it unset.

## Wiring

- Built as a WASI reactor (`-mexec-model=reactor`). Exports `alloc`, `handle`, `body_ptr/len`,
  `type_ptr/len` via `@_expose(wasm)`.
- `src/index.js` statically imports `hello.wasm`, instantiates lazily on the first request, calls
  `_initialize`, writes `"<METHOD> <URL>"` into memory and reads status / content type / body back.
- WASI imports: `random_get` (`crypto.getRandomValues`), `clock_time_get` (`Date.now()`);
  `fd_write/fd_seek/fd_close` are ENOSYS stubs (only used for fatal-error output).

## Who does what

| Job | Implementation |
| --- | --- |
| Routing / query parsing | hand-written over UTF-8 bytes (no URL type in Embedded Swift; no percent-decoding) |
| JSON | hand-written string (Embedded Swift has no Foundation/Codable `JSONEncoder`) |
| RNG | stdlib `Int.random(in:)` → `SystemRandomNumberGenerator` → WASI `random_get` |
| Time | wasi-libc `timespec_get` + `gmtime_r` + `strftime`, milliseconds appended by hand |

## wasm-opt

Works with the shared policy: 178,308 → 58,827 bytes. Do not pass `--strip-all` to the linker: it
drops the `target_features` section and wasm-opt then rejects `memory.copy/fill` (bulk memory).

## Caveats

- Routing compares bytes, not `String`s: `String` equality in Embedded Swift pulls in the Unicode
  normalization tables (link errors without `libswiftUnicodeDataTables.a`, and much larger output).
- Top-level code in `main.swift` never runs in a reactor, so all globals live in `Worker.swift`.
- The lead serializes JSON with `NewCodable` (`experimental/new-codable` branch of a swift-foundation
  fork). Not attempted here: it needs a host swift-syntax macro build.
- See `../swift-foundation` for the non-Embedded build with Foundation's `JSONEncoder`.
