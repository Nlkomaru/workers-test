# c-minimal

Freestanding C worker implementing [SPEC.md](../../SPEC.md) with no libc and no WASI. Everything is hand-written.

- Toolchain: [wasi-sdk](https://github.com/WebAssembly/wasi-sdk) 34 (clang 23.1.0), used only as clang + wasm-ld; target `wasm32`, `-nostdlib -Wl,--no-entry`.
- Setup: `./setup.sh` downloads wasi-sdk 34 to `~/.local/opt/wasi-sdk-34.0-x86_64-linux` (override with `WASI_SDK`).
- Build: `pnpm run build` (`build.sh`: `clang -Oz -Wl,--gc-sections -Wl,--strip-all`, then shared wasm-opt).

## Which library does each job

| Job | Implementation |
| --- | --- |
| Routing, URL and query parsing | Hand-written byte scanning |
| JSON | Hand-written string building (C has no standard JSON library) |
| RNG | Host import `env.random_u32` (`crypto.getRandomValues`), mapped to `1..=sides` by rejection sampling in wasm |
| Time | Host import `env.now_ms` (`Date.now()`), formatted in wasm with Howard Hinnant's `civil_from_days` |

## Wiring

`src/index.js` statically imports `hello.wasm` and instantiates it lazily on the first request with the two `env` imports. Per request it writes `request.url` into a static wasm buffer, calls `handle(len, isGet)` for the status, and reads the body and content type back from wasm memory.

## Size

wasm-opt runs fine but barely changes the module (2,048 -> 2,035 bytes).

## Caveats

- Query values are not percent-decoded.
- On NixOS the prebuilt clang needs `libtinfo.so.6`; `build.sh` adds ncurses from nixpkgs if needed.
