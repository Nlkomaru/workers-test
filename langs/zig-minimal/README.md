# zig-minimal (wasm32-freestanding, hand-written glue)

- Toolchain: Zig 0.17.1 (pinned in `mise.toml`, installed by `setup.sh` via `mise install zig`).
- SDK: none. This uses plain `zig build-exe -target wasm32-freestanding -O ReleaseSmall -fno-entry -rdynamic`.
- Build: `pnpm run build` (runs `build.sh`, then `cf build`).

## How it works

`src/main.zig` exports `respond()`, which serializes `.{ .message = "hello world" }` with
`std.json.Stringify.valueAlloc` into a 256-byte `FixedBufferAllocator` and returns the length. It
also exports `body_ptr()`, which returns the address of the bytes. The wasm has no imports.
`src/index.js` (copied to `dist/index.js`) does `import mod from "./hello.wasm"` and creates a
`new WebAssembly.Instance(mod, {})`. On each request it calls `respond()`, decodes the bytes from
`exports.memory`, and returns them with `content-type: application/json`.

## wasm-opt

It works with the same feature flags as `zig` (Zig emits bulk-memory etc. without a
`target_features` section). Size: 5196 -> 4210 bytes.

## Caveats

- Most of the wasm is the generic `std.Io.Writer` and allocator code that `valueAlloc` pulls in.
  Writing into a fixed buffer with `std.json.Stringify.value` and no allocator would likely be smaller.
