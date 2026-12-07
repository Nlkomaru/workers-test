# MoonBit

Hello-world Worker written in MoonBit, compiled to the `wasm-gc` target with hand-written JS glue.

## Toolchain

- MoonBit `moon 0.1.20261126 (ccd306a)`, `moonc v1.0.0-rc1+3c0520448`, installed with the official installer (`https://cli.moonbitlang.com/install/unix.sh`) into `~/.local/share/moonbit/0.1.20261126` (`MOON_HOME`). `build.sh` checks for that exact version.
- wasm-opt from binaryen 132 (repo `node_modules`).

To reinstall: `MOON_HOME=$HOME/.local/share/moonbit/0.1.20261126 SHELL=/bin/sh bash unix.sh latest`. `latest` resolved to 0.1.20261126 on 2026-12-07. Setting `SHELL=/bin/sh` keeps the installer from editing your shell rc files.

## Approach

There is no maintained MoonBit Workers SDK that targets wasm. The examples on GitHub (`peter-jerry-ye/worker`, `etoal83/hello-moonbit-cfw`, `mizchi/cloudflare-starterkit-mbt`) all use MoonBit's JS backend, so this variant uses a bare wasm-gc module with no SDK.

- `src/lib.mbt` builds the body with the builtin `Json` type: the literal `{ "message": "hello world" }`, then `.stringify()`. The package is a `foreign_library`, and its functions are exported with `#export_name`. It exports `body()`, `str_len(s)` and `str_code_unit(s, i)`.
- `js/index.js` (copied to `dist/index.js`) imports `./hello.wasm` statically, instantiates it with no imports, calls `body()`, copies the opaque GC string out one UTF-16 code unit at a time, and returns it with `content-type: application/json`.

### Why `use-js-builtin-string` isn't used

With `use-js-builtin-string`, the module imports `wasm:js-string` functions and string constants from the `_` module. Workers compiles the statically imported module itself, without the `builtins: ["js-string"]` compile option, so those imports must come from JS. The constants and most functions can be supplied from JS, but `fromCharCodeArray` reads a wasm GC `i16` array, and JS has no way to read one. A probe on `cf dev` confirmed that the JS polyfill was called, which means the builtins were not active. So the build uses plain wasm-gc strings, plus accessor exports.

## Build

```sh
cd langs/moonbit && pnpm run build   # build.sh then cf build
```

## wasm-opt

It works with GC feature flags (`--enable-gc --enable-reference-types --enable-bulk-memory --enable-multivalue --enable-tail-call --enable-exception-handling --enable-nontrapping-float-to-int --enable-sign-ext`). The wasm shrinks from 17,445 to 11,838 bytes (6,672 gzip).

## Other target (not deployed)

The linear-memory `wasm` target builds the same source to 26,158 bytes raw, and to 16,483 bytes (8,060 gzip) after wasm-opt (it also needs `--enable-simd`). It is larger, and it would need glue that reads the string from exported memory, so it was not wired up or verified on Workers.

## Caveats

- Copying the string one code unit at a time crosses the JS/wasm boundary once per character. That is fine for a small body but slow for large ones.
- `link.*.exports` in `moon.pkg` is deprecated in this MoonBit version. Use `#export_name` with `pkgtype(kind: "foreign_library")` instead.
