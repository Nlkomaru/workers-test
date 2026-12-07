# tinygo

TinyGo with the `wasm` target, using the Workers SDK [syumai/workers-go](https://github.com/syumai/workers-go) and its TinyGo mode.

## Toolchain

- TinyGo 0.45.0 (LLVM 22.1.4), with Go 1.27.4 as the stdlib source. Both come from the repo `mise.toml`.
- `github.com/syumai/workers-go v0.36.0`, pinned in `go.mod`/`go.sum`. The SDK needs TinyGo >= 0.42.0 for `net/http`.

## Approach

- `main.go` is the same as in `langs/go`: `workers.Serve` with an `http.Handler`, and the body built by `encoding/json` (`json.Marshal`). `encoding/json` builds and works with TinyGo 0.45.
- `build.sh`:
  1. `go run github.com/syumai/workers-go/cmd/workers-assets-gen -mode=tinygo -o dist` writes the TinyGo `wasm_exec.js`, `runtime.mjs` and `worker.mjs`.
  2. `tinygo build -o dist/app.wasm -target wasm -no-debug -opt=z .`
  3. Renames `worker.mjs` to `index.js`.
  4. Runs `../../scripts/opt-wasm.sh dist` with no extra flags.
- Setup (CI): `./setup.sh` installs the tools pinned in `./mise.toml` with `mise install` (no-op if they are already installed) and runs `go mod download`. `build.sh` runs tools through `mise exec --`.
- Build: `pnpm run build`.

## How the wasm is wired

The wiring is the same as in `langs/go`. `runtime.mjs` statically imports `./app.wasm`, and `index.js` instantiates it with `new WebAssembly.Instance` for each request and calls the `handleRequest` function that Go registers.

## wasm-opt

It works with no feature flags. The wasm goes from 1,576,100 B to 1,496,768 B (-5.0%), and the worker still passes the check.

## Caveats

- The SDK's `wasm_exec_tinygo.js` is an older copy than TinyGo 0.45's own `targets/wasm_exec.js`. It does not have 0.45's `runtime.walltime` import or the `sleepTicks` millisecond-rounding fix for Workers. This binary does not import `runtime.walltime`, so it runs, but `time.Sleep` may behave differently from upstream TinyGo.
- The wasm is ~1.5 MB raw because the SDK pulls in `net/http`, and `encoding/json` uses reflection. This was not broken down per package.
