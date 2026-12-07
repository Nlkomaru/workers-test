# c

C worker implementing [SPEC.md](../../SPEC.md) (`/hello`, `/dice?sides=N`, `/time`, 404) with wasi-libc and [cJSON](https://github.com/DaveGamble/cJSON).

- Toolchain: [wasi-sdk](https://github.com/WebAssembly/wasi-sdk) 34 (clang 23.1.0, wasi-libc), target `wasm32-wasip1`, reactor model (`-mexec-model=reactor`).
- Setup: `./setup.sh` downloads wasi-sdk 34 to `~/.local/opt/wasi-sdk-34.0-x86_64-linux` (override with `WASI_SDK`).
- Build: `pnpm run build` (`build.sh`: `clang -Oz -flto -Wl,--gc-sections -Wl,--strip-all`, then shared wasm-opt).

## Which library does each job

| Job | Implementation |
| --- | --- |
| Routing, URL and query parsing | Hand-written with `strstr` / `strchr` / `strcmp` (libc has no URL parser) |
| `sides` validation | Digit check, then `strtol` |
| JSON | cJSON v1.7.19, vendored unmodified in `vendor/cjson/` (MIT) |
| RNG | wasi-libc `arc4random_uniform` (seeded via WASI `random_get`) |
| Time | `clock_gettime(CLOCK_REALTIME)` (WASI `clock_time_get`) + `gmtime_r` + `strftime`, milliseconds via `snprintf` |

## Wiring

`src/index.js` (hand-written) statically imports `hello.wasm` and, on the first request, instantiates it and calls `_initialize`. Workers forbid random values at global scope, and wasi-libc reads randomness during init, so this happens inside the request. Per request the glue writes `request.url` into a static wasm buffer (`req_buf`) and calls `handle(len, isGet)`, which returns the status. It then reads the body (`resp_ptr`/`resp_len`) and the content type (`ctype_ptr`/`ctype_len`) back from wasm memory.

WASI imports: `random_get` (`crypto.getRandomValues`), `clock_time_get` (`Date.now()` in ns), and `fd_write`/`fd_close` (stubbed to `ENOSYS`, never called).

## Size

wasm-opt (`-Oz --strip-debug --strip-producers`) runs fine but barely changes the module (49,173 -> 49,148 bytes); LLVM `-Oz -flto` already did the work. Most of the size is wasi-libc's `printf` family (cJSON formats numbers with `sprintf("%1.15g")`, which pulls in float formatting), malloc, and the time/locale code.

## Caveats

- Query values are not percent-decoded (`sides=%31` is rejected).
- On NixOS the prebuilt wasi-sdk clang needs `libtinfo.so.6`; `build.sh` adds ncurses from nixpkgs to `LD_LIBRARY_PATH` if clang fails to start. Not needed on Ubuntu.
- See `../c-minimal` for a freestanding variant.
