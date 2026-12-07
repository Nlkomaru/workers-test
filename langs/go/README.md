# go

Standard Go compiled with `GOOS=js GOARCH=wasm`, using the Workers SDK [syumai/workers-go](https://github.com/syumai/workers-go). It implements the endpoints in `SPEC.md` (`/hello`, `/dice`, `/time`, 404).

## Toolchain

- Go 1.27.4, pinned in `./mise.toml` (also in the repo root `mise.toml`).
- `github.com/syumai/workers-go v0.36.0`, pinned in `go.mod`/`go.sum`. The old path `github.com/syumai/workers` is now a deprecated forwarding module, so this uses the new path.

## Which library does what (all inside wasm)

| Job | Library |
| --- | --- |
| Request/response bridge | `workers.Serve` (workers-go) turns the JS `Request` into `*http.Request` |
| Routing, 404 | `net/http` `ServeMux` with Go 1.22 method patterns (`"GET /hello"`) |
| Query parsing | `net/url` (`req.URL.Query()`), `strconv.ParseUint` for `sides` |
| JSON | `encoding/json` (`json.Marshal` of structs) |
| RNG | `math/rand/v2` ChaCha8, seeded per request from `crypto/rand` (the Go runtime calls `crypto.getRandomValues`) |
| Time | `time.Now().UTC().Format("2006-01-02T15:04:05.000Z")` (the clock comes from `Date.now()` through `wasm_exec.js`) |

## Build

- Setup (CI): `./setup.sh` installs the tools pinned in `./mise.toml` with `mise install go` (no-op if they are already installed) and runs `go mod download`.
- Build: `pnpm run build` runs `build.sh`, then `cf build`. `build.sh` runs every tool through `mise exec --` and runs the heavy steps under `nice -n 19`:
  1. `go run github.com/syumai/workers-go/cmd/workers-assets-gen -mode=go -o dist` writes the SDK glue: `wasm_exec.js` (Go's file with a small SDK patch), `runtime.mjs` and `worker.mjs`.
  2. `GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" -o dist/app.wasm .`
  3. Renames `worker.mjs` to `index.js` (the entry point). The content is not changed.
  4. Runs `../../scripts/opt-wasm.sh dist` with feature flags.

## How the wasm is wired

`runtime.mjs` does `import mod from "./app.wasm"` (a `WebAssembly.Module`). For each request, `index.js` creates `new WebAssembly.Instance(mod, go.importObject)`, runs the Go program, waits for the `workers.ready` import, and calls the `handleRequest` function that Go registers. Nothing is compiled from bytes at runtime. The program runs per request, so nothing touches randomness or the clock at global scope.

## wasm-opt

- Without flags, wasm-opt fails validation: Go 1.27 emits bulk-memory (`memory.fill`/`memory.copy`), sign-ext and non-trapping float-to-int ops.
- It works with `WASM_OPT_FLAGS="--enable-bulk-memory --enable-bulk-memory-opt --enable-sign-ext --enable-nontrapping-float-to-int --enable-mutable-globals"`. On the v1 hello-world build it took the wasm from 7,035,458 B to 6,513,969 B (-7.4%). The worker still passes the check.

## Caveats

- The glue starts a new Go instance (with the Go runtime) on every request. This is how the SDK works.
- This is the largest variant: ~2 MB gzip in total, under the 3 MB gzip limit of the free plan.
- A full `go build` plus wasm-opt takes about 70 s.
