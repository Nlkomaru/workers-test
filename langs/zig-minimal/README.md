# zig-minimal (wasm32-freestanding, hand-written glue)

- Toolchain: Zig 0.17.1 (pinned in `mise.toml`, installed by `setup.sh` via `mise install zig`).
- SDK: none. This uses plain `zig build-exe -target wasm32-freestanding -O ReleaseSmall -fno-entry -rdynamic`.
- Build: `pnpm run build` (runs `build.sh`, then `cf build`).

## How it works

Implements SPEC.md (`/hello`, `/dice?sides=N`, `/time`, 404). It uses only the Zig standard library,
with no SDK. The endpoint logic is in `src/app.zig`, an identical copy of the one in `zig`.

| Job | Library |
| --- | --- |
| Routing | hand-written path compare (`std.mem.eql`) |
| URL / query parsing | `std.Uri.parse` + `Component.toRawMaybeAlloc`, `std.mem.splitScalar` for `&`/`=`, `std.fmt.parseInt` |
| JSON | `std.json.Stringify.valueAlloc` |
| RNG | `std.Random.DefaultPrng`, seeded per request from the `env.random_get` import (`crypto.getRandomValues`) |
| Time | the `env.now_ms` import (`Date.now()`) + `std.time.epoch` + `std.fmt.allocPrint` |

Memory comes from a 16 KiB static `FixedBufferAllocator`, which is reset on each request.

How the wasm and JS fit together (`src/main.zig` and `src/index.js`):

- The glue does `import mod from "./hello.wasm"` and creates the instance lazily inside the first
  `fetch`, because Workers forbid randomness and timers at global scope.
- For each request, the glue writes `"<METHOD> <URL>"` into a 4 KiB wasm buffer (`input_ptr` / `input_cap`)
  and calls `handle(len)`, which returns the status. Longer requests get a 404.
- The glue then reads the body and content type back out of `exports.memory` (`body_ptr` / `body_len` /
  `ctype_ptr` / `ctype_len`).

## wasm-opt

It works with the same feature flags as `zig` (Zig emits bulk-memory etc. without a
`target_features` section). Size: 14777 -> 12634 bytes.

## Caveats

- Most of the wasm is std code: the generic `std.Io.Writer` and formatting code that `valueAlloc` and
  `allocPrint` pull in, plus `std.Uri`.
