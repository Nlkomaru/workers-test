# go

Standard Go compiled with `GOOS=js GOARCH=wasm`, using the Workers SDK [syumai/workers-go](https://github.com/syumai/workers-go).

## Toolchain

- Go 1.27.4 (from the repo `mise.toml`)
- `github.com/syumai/workers-go v0.36.0`, pinned in `go.mod`/`go.sum`. The old path `github.com/syumai/workers` is now a deprecated forwarding module, so this uses the new path.

## Approach

- `main.go` passes an `http.Handler` to `workers.Serve`. The body is built with `encoding/json` (`json.Marshal` of a struct) inside wasm.
- `build.sh`:
  1. `go run github.com/syumai/workers-go/cmd/workers-assets-gen -mode=go -o dist` writes the SDK glue: `wasm_exec.js` (Go's `wasm_exec.js` with a small SDK patch), `runtime.mjs` and `worker.mjs`.
  2. `GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" -o dist/app.wasm .`
  3. Renames `worker.mjs` to `index.js` (the entry point). The content is not changed.
  4. Runs `../../scripts/opt-wasm.sh dist` with feature flags.
- Setup (CI): `./setup.sh` installs the tools pinned in `./mise.toml` with `mise install` (no-op if they are already installed) and runs `go mod download`. `build.sh` runs tools through `mise exec --`.
- Build: `pnpm run build` (runs `build.sh`, then `cf build`).

## How the wasm is wired

`runtime.mjs` does `import mod from "./app.wasm"` (a `WebAssembly.Module`). `index.js` creates `new WebAssembly.Instance(mod, go.importObject)` for each request, runs the Go program, waits for the `workers.ready` import, and calls the `handleRequest` function that Go registers. Nothing is compiled from bytes at runtime.

## wasm-opt

- Without flags, wasm-opt fails validation: Go 1.27 emits bulk-memory (`memory.fill`/`memory.copy`), sign-ext and non-trapping float-to-int ops.
- With `WASM_OPT_FLAGS="--enable-bulk-memory --enable-bulk-memory-opt --enable-sign-ext --enable-nontrapping-float-to-int --enable-mutable-globals"` it works. The wasm goes from 7,035,458 B to 6,513,969 B (-7.4%), and the worker still passes the check.

## Caveats

- The glue starts a new Go instance (with the Go runtime) on every request. This is how the SDK works.
- A wasm this size (~1.95 MB gzip in total) is under the 3 MB gzip limit of the free plan, but it is the largest variant.
- A full `go build` plus wasm-opt takes about 70 s.
