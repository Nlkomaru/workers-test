# MoonBit

Worker written in MoonBit (SPEC v2 endpoints), compiled to the `wasm-gc` target with hand-written JS glue.

## Toolchain

- MoonBit `moon 0.1.20261126 (ccd306a)`, `moonc v1.0.0-rc1+3c0520448`, installed with the official installer (`https://cli.moonbitlang.com/install/unix.sh`) into `~/.local/share/moonbit/0.1.20261126` (`MOON_HOME`). `build.sh` checks for that exact version.
- wasm-opt from binaryen 132 (repo `node_modules`).

`setup.sh` installs the toolchain if it is missing; it is a no-op once the toolchain is there. Caveat: `https://cli.moonbitlang.com/binaries/0.1.20261126/...` returns 403 and only `latest` resolves (checked 2026-12-07), so `setup.sh` on a fresh machine may fail. If it does, run `MOON_HOME=$HOME/.local/share/moonbit/0.1.20261126 SHELL=/bin/sh bash unix.sh latest`. That works only while latest is still 0.1.20261126, and `build.sh` checks the version. Setting `SHELL=/bin/sh` keeps the installer from editing your shell rc files.

## Approach

There is no maintained MoonBit Workers SDK that targets wasm. The examples on GitHub (`peter-jerry-ye/worker`, `etoal83/hello-moonbit-cfw`, `mizchi/cloudflare-starterkit-mbt`) all use MoonBit's JS backend, so this variant uses a bare wasm-gc module with no SDK and implements SPEC.md (`/hello`, `/dice`, `/time`, 404) inside wasm.

Which library does each job (all in `src/lib.mbt`):

| Job | Implementation |
| --- | --- |
| Routing | hand-written `match` on the path |
| URL and query parsing | hand-written with `StringView.find` and `split`. MoonBit core has no URL parser, and there is no percent-decoding. |
| Integer parsing | checks that every character is a digit, then calls `@string.parse_int` and checks the range 1..=1000000 |
| JSON | builtin `Json` literals and `.stringify()` |
| RNG | `@random.Rand::chacha8`, seeded per request with 32 bytes from the host import `host.random_u32` (`crypto.getRandomValues`) |
| Clock | `@env.now()`, which imports `__moonbit_time_unstable.now`; the glue supplies `BigInt(Date.now())` |
| Time formatting | hand-written civil-from-days (Hinnant). Core has no date/time library. |

The package is a `foreign_library` and uses `#export_name` (in this version `link.exports` is deprecated). `js/index.js` (copied to `dist/index.js`) imports `./hello.wasm` statically and creates the instance lazily on the first request. It copies `request.method` and `request.url` in one UTF-16 code unit at a time through `input_new` and `input_push`, calls `handle`, and reads status, content type and body back through `resp_*`, `str_len` and `str_code_unit`.

### Why `use-js-builtin-string` isn't used

With `use-js-builtin-string`, the module imports `wasm:js-string` functions and string constants from the `_` module. Workers compiles the statically imported module itself, without the `builtins: ["js-string"]` compile option, so those imports must come from JS. The constants and most functions can be supplied from JS, but `fromCharCodeArray` reads a wasm GC `i16` array, and JS has no way to read one. A probe on `cf dev` confirmed that the JS polyfill was called, which means the builtins were not active. So the build uses plain wasm-gc strings, plus accessor exports.

## Build

```sh
cd langs/moonbit && pnpm run build   # build.sh then cf build
```

## wasm-opt

It works with GC feature flags (`--enable-gc --enable-reference-types --enable-bulk-memory --enable-multivalue --enable-tail-call --enable-exception-handling --enable-nontrapping-float-to-int --enable-sign-ext`). The SPEC v2 wasm is 22,697 bytes after wasm-opt.

## Other target (not deployed)

These sizes are for the earlier hello-world-only build. The linear-memory `wasm` target built to 26,158 bytes raw, and to 16,483 bytes after wasm-opt (which also needs `--enable-simd`). The wasm-gc build of the same code was 11,838 bytes. The `wasm` target was not wired up or checked on Workers.

## Caveats

- Strings cross the JS/wasm boundary one code unit per call, in both directions. That is fine for short URLs and bodies but slow for large ones.
- `split_url` does not percent-decode the query.
- `link.*.exports` in `moon.pkg` is deprecated in this MoonBit version. Use `#export_name` with `pkgtype(kind: "foreign_library")` instead.
