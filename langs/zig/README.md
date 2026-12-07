# zig (workers-zig SDK)

- Toolchain: Zig 0.16.0 (pinned in `mise.toml`, installed by `setup.sh` via `mise install zig`).
- SDK: [nilslice/workers-zig](https://github.com/nilslice/workers-zig), pinned to commit `c82686d8c4c612ce59b4ba197d0054a8546c5738` in `build.zig.zon`.
- Build: `pnpm run build` (runs `build.sh`, which runs `zig build -Doptimize=ReleaseSmall`, then `cf build`).

## How it works

`src/main.zig` exports `pub fn fetch(...)`. It serializes `.{ .message = "hello world" }` with
`std.json.Stringify.valueAlloc` (using `env.allocator`) and returns `workers.Response.json(body)`.
The SDK compiles this to `wasm32-wasi` and also writes `entry.js` and `shim.js`. `shim.js` holds the
SDK's JS glue: it statically imports `./worker.wasm` and instantiates the module, and it implements
WASI on top of `node:*` modules. It uses JSPI when the runtime has it. `build.sh` copies `entry.js` to
`dist/index.js`, and copies `shim.js` and `worker.wasm` next to it.

The worker needs `compatibilityFlags: ["nodejs_compat"]`, which is set in `cloudflare.config.ts`,
because `shim.js` imports `node:fs`, `node:process`, `node:tls` and `node:stream`.

## wasm-opt

It works, but it needs feature flags: Zig's default wasm CPU emits bulk-memory (and other)
instructions without writing a `target_features` section, so `build.sh` passes
`--enable-bulk-memory --enable-bulk-memory-opt --enable-sign-ext --enable-mutable-globals
--enable-nontrapping-float-to-int --enable-multivalue --enable-reference-types`.
Size: 9650 -> 7664 bytes.

## Caveats

- workers-zig does not build with Zig 0.17.1, the latest stable release: `src/entry.zig` reads
  `@typeInfo(T).@"struct".decls`, and 0.17 removed that field. That is why this variant pins 0.16.0.
  `zig-minimal` uses 0.17.1.
- Most of the bundle is the ~94 KB `shim.js`, which is bundled unminified. The wasm itself is small.
- `zig build` fetches the dependency into `zig-pkg/` (gitignored), so the first build needs network access.
