# c-minimal

Freestanding C worker: no libc, no WASI, and the body `{"message":"hello world"}` is a hand-written string constant (C has no standard JSON library).

- Toolchain: [wasi-sdk](https://github.com/WebAssembly/wasi-sdk) 34 (clang 23.1.0), used only as a clang/wasm-ld; target `wasm32`, `-nostdlib -Wl,--no-entry`.
- Setup: `./setup.sh` downloads wasi-sdk 34 to `~/.local/opt/wasi-sdk-34.0-x86_64-linux` (override with `WASI_SDK`).
- Build: `pnpm run build` (`build.sh`: `clang -Oz -Wl,--gc-sections -Wl,--strip-all`, then shared wasm-opt).

## Wiring

`src/index.js` statically imports `hello.wasm` and instantiates it with no imports. The wasm exports `memory`, `body_ptr` and `body_len`; the JS copies the bytes out of linear memory into the response.

## Size

wasm-opt runs fine; it does not change the 263-byte module.

## Caveats

- The JSON is not produced by a serializer; see `../c` for the cJSON variant.
- On NixOS the prebuilt clang needs `libtinfo.so.6`; `build.sh` adds ncurses from nixpkgs if needed.
