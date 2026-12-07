# javy

JavaScript compiled to a WASI preview1 command module with
[Javy](https://github.com/bytecodealliance/javy) 9.1.0. Javy embeds QuickJS. This is the
statically linked build: one wasm holds the QuickJS engine and the pre-compiled bytecode.

## Toolchain

- javy 9.1.0, the release binary installed by mise's GitHub backend (`langs/javy/mise.toml`,
  `"github:bytecodealliance/javy" = "9.1.0"`). `./setup.sh` installs it, and `build.sh` finds it with `mise which javy`.
- wasm-opt from the repo root (binaryen 132).

## Build

```sh
cd langs/javy && pnpm run build   # build.sh + cf build
```

`build.sh` runs `javy build -C source=omitted -J simd-json-builtins=n src/main.js`:
- `source=omitted` drops the embedded JS source section.
- `simd-json-builtins=n` keeps QuickJS's native `JSON.stringify`.

It then copies the JS glue and runs `scripts/opt-wasm.sh`.

## What runs where

All of the following is in `src/main.js` and runs inside QuickJS in the wasm:
- Routing: a hand-written `switch` on the path.
- Query parsing: done by hand with `decodeURIComponent`, because Javy exposes no `URL` / `URLSearchParams`.
- JSON: QuickJS `JSON.stringify`.
- RNG: `Math.random`.
- Time: `new Date().toISOString()`.

The guest reads `"METHOD URL"` from stdin (`Javy.IO.readSync`) and writes `STATUS\nCONTENT-TYPE\nBODY` to
stdout (`Javy.IO.writeSync`).

## Wiring

`dist/index.js` statically imports `main.wasm` as a `WebAssembly.Module`. For each request it
instantiates the module with a hand-written WASI shim (`src/wasi.js`):
- `fd_read` serves the request line on stdin.
- `fd_write` captures stdout.
- `clock_time_get` uses `Date.now()`.
- `random_get` uses `crypto.getRandomValues`.
- `proc_exit` throws.
- env, fdstat, close and seek are stubs.

After `_start` finishes, the shim parses the framed stdout into a `Response`.

## wasm-opt

Works: 1,359,866 -> 1,355,368 bytes. The module is mostly a Wizer snapshot of QuickJS, so there is little to remove.

## Caveats

- The wasm does not import `random_get`. QuickJS seeds `Math.random` from `clock_time_get` (ms resolution) when the
  request runs. The values change per request, but they come from the clock, not from host entropy. Two requests
  that start in the same millisecond can return the same roll. Javy has no JS entropy API. Fixing this needs a
  custom Javy plugin.
- A new instance per request means re-instantiating a ~1.3 MB module (about 10-20 ms in `cf dev`).
- See `../javy-dynamic` for the dynamically linked build (plugin + tiny bytecode module).
