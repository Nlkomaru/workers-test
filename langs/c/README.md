# c

C worker that builds `{"message":"hello world"}` with [cJSON](https://github.com/DaveGamble/cJSON) (C has no standard JSON library; cJSON is the de facto small one).

- Toolchain: [wasi-sdk](https://github.com/WebAssembly/wasi-sdk) 34 (clang 23.1.0, wasi-libc), target `wasm32-wasip1`, reactor model (`-mexec-model=reactor`).
- JSON: cJSON v1.7.19, vendored unmodified in `vendor/cjson/` (MIT, see `vendor/cjson/LICENSE`).
- Setup: `./setup.sh` downloads wasi-sdk 34 to `~/.local/opt/wasi-sdk-34.0-x86_64-linux` (override with `WASI_SDK`).
- Build: `pnpm run build` (`build.sh`: `clang -Oz -flto -Wl,--gc-sections -Wl,--strip-all`, then shared wasm-opt).

## Wiring

`src/index.js` (hand-written) statically imports `hello.wasm` and instantiates it with `new WebAssembly.Instance`. The wasm exports `memory`, `_initialize`, `body_ptr` and `body_len`; the JS reads the bytes from linear memory and returns them as the response body.

wasi-libc pulls in three WASI imports: `fd_write`, `fd_close` (stubbed to return `ENOSYS`) and `random_get` (backed by `crypto.getRandomValues`). `_initialize` calls `random_get`, and Workers forbid random values in global scope, so the instance is created lazily on the first request.

## Size

wasm-opt (`-Oz --strip-debug --strip-producers`) runs fine but leaves the module unchanged at 41,162 bytes; LLVM `-Oz -flto` already did the work. Most of the size is wasi-libc's `printf` family (cJSON formats numbers with `sprintf("%1.15g")`, which links in float formatting) plus malloc.

## Caveats

- On NixOS the prebuilt wasi-sdk clang needs `libtinfo.so.6`; `build.sh` adds ncurses from nixpkgs to `LD_LIBRARY_PATH` if clang fails to start. Not needed on Ubuntu.
- See `../c-minimal` for a freestanding variant with a hand-written string.
