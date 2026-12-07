# zig (workers-zig SDK)

- Toolchain: Zig 0.16.0 (pinned in `mise.toml`, installed by `setup.sh` via `mise install zig`).
- SDK: [nilslice/workers-zig](https://github.com/nilslice/workers-zig), pinned to commit `c82686d8c4c612ce59b4ba197d0054a8546c5738` in `build.zig.zon`.
- Build: `pnpm run build` (runs `build.sh`, which runs `zig build -Doptimize=ReleaseSmall`, then `cf build`).

## How it works

Implements SPEC.md (`/hello`, `/dice?sides=N`, `/time`, 404).

| Job | Library |
| --- | --- |
| Routing | workers-zig `Router` (`Router.serve` / `Router.get`) |
| URL / query parsing | `std.Uri.parse` + `Component.toRawMaybeAlloc`, `std.mem.splitScalar` for `&`/`=`, `std.fmt.parseInt` |
| JSON | `std.json.Stringify.valueAlloc` (with `env.allocator`) |
| RNG | `std.Random.DefaultPrng`, seeded per request from WASI `random_get` (the shim calls `crypto.getRandomValues`) |
| Time | WASI `clock_time_get` (the shim calls `Date.now()`) + `std.time.epoch` + `std.fmt.allocPrint` |

`src/main.zig` holds the SDK handlers. `src/app.zig` holds the endpoint logic, and `zig-minimal` uses an
identical copy of it. The SDK compiles to `wasm32-wasi` and also writes `entry.js` and `shim.js`.
`shim.js` holds the SDK's JS glue: it statically imports `./worker.wasm`, instantiates the module, and
implements WASI on top of `node:*` modules. It uses JSPI when the runtime has it. `build.sh` copies
`entry.js` to `dist/index.js`, and copies `shim.js` and `worker.wasm` next to it.

The worker needs `compatibilityFlags: ["nodejs_compat"]`, which is set in `cloudflare.config.ts`,
because `shim.js` imports `node:fs`, `node:process`, `node:tls` and `node:stream`.

## wasm-opt

It works, but it needs feature flags: Zig's default wasm CPU emits bulk-memory (and other)
instructions without writing a `target_features` section, so `build.sh` passes
`--enable-bulk-memory --enable-bulk-memory-opt --enable-sign-ext --enable-mutable-globals
--enable-nontrapping-float-to-int --enable-multivalue --enable-reference-types`.
Size: 19107 -> 15829 bytes.

## Caveats

- workers-zig does not build with Zig 0.17.1, the latest stable release: `src/entry.zig` reads
  `@typeInfo(T).@"struct".decls`, and 0.17 removed that field. That is why this variant pins 0.16.0.
  `zig-minimal` uses 0.17.1.
- Most of the bundle is the ~94 KB `shim.js`, which is bundled unminified. The wasm itself is small.
- `zig build` fetches the dependency into `zig-pkg/` (gitignored), so the first build needs network access.
