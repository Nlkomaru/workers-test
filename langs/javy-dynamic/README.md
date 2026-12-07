# javy-dynamic

Same JS program as `../javy` (`../javy/src/main.js`), built with
[Javy](https://github.com/bytecodealliance/javy) 9.1.0 in dynamic mode. It ships two wasm files,
and both count toward the bundle:
- `plugin.wasm` is the default QuickJS plugin from `javy emit-plugin`. It imports WASI.
- `main.wasm` (~340 B) holds the bytecode and imports `memory`, `cabi_realloc` and `invoke` from
  `javy-default-plugin-v4`.

## Toolchain / build

- javy 9.1.0 via mise (`mise.toml`, `./setup.sh`), the same as `../javy`.
- `pnpm run build` runs `build.sh`, which does the following:
  1. `javy emit-plugin`
  2. `javy build -C dynamic -C plugin=dist/plugin.wasm -C source=omitted`
  3. `WASM_OPT_FLAGS=--enable-bulk-memory scripts/opt-wasm.sh`. `main.wasm` uses a passive data segment, and
     wasm-opt rejects it without the flag.

## Wiring

`index.js` statically imports both modules. For each request it does the following:
1. Instantiates the plugin with the shared WASI shim (`../javy/src/wasi.js`).
2. Instantiates `main.wasm` with the plugin's exports as `javy-default-plugin-v4`.
3. Runs `_start` and turns the framed stdout into a `Response`.

The two variants route, parse the query, encode JSON, generate random numbers and format time the same way.

## wasm-opt

Works:
- `plugin.wasm`: 1,341,746 -> 1,336,255 bytes.
- `main.wasm`: 406 -> ~340 bytes.

## Caveats

- `-J` options are not accepted together with `-C plugin=`. JSON therefore uses the default plugin's
  configuration (Javy's simd-json `JSON.stringify` override) instead of QuickJS's native one.
- `Math.random` is seeded from the clock, not from `random_get`, as described in `../javy/README.md`.
