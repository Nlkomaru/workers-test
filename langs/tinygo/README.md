# tinygo

TinyGo with the `wasm` target, using the Workers SDK [syumai/workers-go](https://github.com/syumai/workers-go) and its TinyGo mode. It implements the endpoints in `SPEC.md` (`/hello`, `/dice`, `/time`, 404).

## Toolchain

- TinyGo 0.45.0 (LLVM 22.1.4), with Go 1.27.4 as the stdlib source. Both are pinned in `./mise.toml`.
- `github.com/syumai/workers-go v0.36.0`, pinned in `go.mod`/`go.sum`. The SDK needs TinyGo >= 0.42.0 for `net/http`.

## Which library does what (all inside wasm)

| Job | Library |
| --- | --- |
| Request/response bridge | `workers.Serve` (workers-go) |
| Routing, 404 | `net/http` `ServeMux` with plain path patterns (`"/hello"`; see Caveats) |
| Query parsing | `net/url` (`req.URL.Query()`), `strconv.ParseUint` for `sides` |
| JSON | `encoding/json` (`json.Marshal` of structs). It builds and works under TinyGo 0.45. |
| RNG | `math/rand/v2` ChaCha8, seeded per request from `crypto/rand` (`runtime.getRandomData` → `crypto.getRandomValues`) |
| Time | `time.Now().UTC().Format("2006-01-02T15:04:05.000Z")` (`runtime.walltime` → `Date.now()`) |

Apart from the route patterns, `main.go` is the same as in `langs/go`.

## Build

- Setup (CI): `./setup.sh` installs the tools pinned in `./mise.toml` with `mise install go tinygo` (no-op if they are already installed) and runs `go mod download`.
- Build: `pnpm run build` runs `build.sh`, then `cf build`. `build.sh`:
  1. `go run github.com/syumai/workers-go/cmd/workers-assets-gen -mode=tinygo -o dist` writes the TinyGo `wasm_exec.js`, `runtime.mjs` and `worker.mjs`.
  2. `tinygo build -o dist/app.wasm -target wasm -no-debug -opt=z .` (under `nice -n 19`).
  3. Renames `worker.mjs` to `index.js`.
  4. Patches `wasm_exec.js` to add the `runtime.walltime` import (see Caveats).
  5. Runs `../../scripts/opt-wasm.sh dist` with no extra flags.

## How the wasm is wired

The wiring is the same as in `langs/go`. `runtime.mjs` statically imports `./app.wasm`, and for each request `index.js` instantiates it with `new WebAssembly.Instance` and calls the `handleRequest` function that Go registers.

## wasm-opt

It works with no feature flags. On the v1 hello-world build it took the wasm from 1,576,100 B to 1,496,768 B (-5.0%). The worker still passes the check.

## Caveats

- **Missing `runtime.walltime` in the SDK glue.** The `wasm_exec_tinygo.js` in workers-go v0.36.0 is older than TinyGo 0.45 and has no `gojs.runtime.walltime` import. TinyGo 0.45 needs it as soon as `time.Now` is used. Without it, instantiation fails and the worker returns 500. `build.sh` adds `"runtime.walltime": () => BigInt(Date.now()) * 1000000n`, the same as upstream TinyGo 0.45's `wasm_exec.js`. The SDK glue also lacks 0.45's `sleepTicks` millisecond-rounding fix; this worker does not sleep.
- **No method patterns.** TinyGo 0.45 ships a forked `net/http` whose `ServeMux` predates Go 1.22 method/wildcard patterns, so `"GET /hello"` never matches. This variant registers `"/hello"` and so on, and accepts any method (the spec only requires GET).
- The wasm is ~1.5 MB raw because the SDK pulls in `net/http`, and `encoding/json` uses reflection. This was not broken down per package.
