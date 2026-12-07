# haskell

A WAI `Application` served on Cloudflare Workers by
[workers-hs](https://github.com/Ojoxux/workers-hs) (`Network.Wai.Handler.Cloudflare`), compiled
with GHC's wasm backend.

## Framework search

| Candidate | Status |
| --- | --- |
| [Ojoxux/workers-hs](https://github.com/Ojoxux/workers-hs) v0.1.2 (0 stars, created 2026-09, pushed 2026-12-07, BSD-3) | **Used.** A WAI handler for the `fetch` event, Workers bindings, a Yesod integration, and a JS runtime (`makeWorker`). It is not on Hackage or npm: the Haskell side is pulled in through its `workers-hs.project` and the JS runtime through git. |
| [konn/ghc-wasm-earthly](https://github.com/konn/ghc-wasm-earthly) (15 stars, pushed 2026-07) | Has a `cloudflare-worker` library and the `steward` RPC framework. Needs `web-sys-hs` (1116 generated modules), is pinned to GHC 9.10/9.12 with a 2024 index-state, and isn't on Hackage. Too heavy to build locally. |
| [ento/worker-haskell-template](https://github.com/ento/worker-haskell-template) | Asterius-based, abandoned in 2023. |

## Toolchain

- [ghc-wasm-meta](https://gitlab.haskell.org/haskell-wasm/ghc-wasm-meta) at commit
  `6900cbe85411a6ee8a0b39b6696f224356b1f134`, `FLAVOUR=9.14`, installed by `setup.sh` into
  `~/.local/share/ghc-wasm-meta-6900cbe` (no root needed).
  - `wasm32-wasi-ghc` 9.14.1.20261206
  - `wasm32-wasi-cabal` (cabal-install 3.18.2.0)
- Hackage is pinned with `index-state` in `cabal.project`. workers-hs is pinned to tag `v0.1.2` in
  `cabal.project` (remote `import:`) and to commit `627d3d6` in `package.json` (npm runtime).
- workers-hs officially targets GHC 9.12. On 9.14 it builds with the `allow-newer` and
  `constraints` lines in `cabal.project`.

## Libraries

| Job | Library |
| --- | --- |
| HTTP abstraction and routing | `wai` (`pathInfo`, `requestMethod`, `responseLBS`) |
| Workers adapter | `wai-handler-cloudflare` (`runCloudflare`) from workers-hs |
| Query parsing | `http-types` (`queryToQueryText`), `text` (`Data.Text.Read.decimal`) |
| JSON | `aeson` (`encode`, `object`) |
| RNG | `random` (`mkStdGen`, `uniformR`), seeded per request by `entropy` (workers-hs shim over `crypto.getRandomValues`) |
| Time | `time` (`getCurrentTime`, `formatTime "%Y-%m-%dT%H:%M:%S%3QZ"`); the clock is WASI `clock_time_get` → `Date.now()` |

## Build

```sh
./setup.sh          # once
pnpm run build      # build.sh + cf build
```

`build.sh` runs `wasm32-wasi-cabal build`, copies the linked `hello.wasm` to `dist/`, generates
`dist/ghc_wasm_jsffi.js` with GHC's `post-link.mjs`, copies `src/index.js`, and runs the shared
`wasm-opt` policy. A cold build compiles about 55 Hackage packages (aeson and its dependency tree,
wai). Locally it took roughly 5 minutes in total with `-j2`, spread over two incremental builds.

## Wiring

- `src/Main.hs` is linked with `-no-hs-main -optl-mexec-model=reactor` and exports
  `foreign export javascript "workerMain" main`, where `main = runCloudflare app`.
- `src/index.js` is the standard workers-hs entry: `export default makeWorker(wasmModule, jsffi)`.
  `hello.wasm` is a static import (a `WebAssembly.Module`), and `jsffi` is GHC's generated glue.
  On the first request, `makeWorker` instantiates the module with its own WASI shim, runs
  `_initialize` and `workerMain`, and then routes each `fetch` into the WAI app.

## wasm-opt

Works with the shared policy and needs no extra flags. 2,922,415 → 1,457,542 bytes.

## Caveats

- workers-hs is young (0 stars, v0.1.x), a single author's project, and not published on Hackage
  or npm.
- `cabal.project` imports workers-hs's project file from a URL, so the build needs network access.
  The imported project also pulls in vendored packages that this app does not use.
- The size is dominated by the GHC RTS, `base`, and aeson.
