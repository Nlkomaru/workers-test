# haskell

Haskell worker built with the GHC wasm backend (WASI reactor + JSFFI).

## Toolchain

- [ghc-wasm-meta](https://gitlab.haskell.org/haskell-wasm/ghc-wasm-meta) at commit
  `6900cbe85411a6ee8a0b39b6696f224356b1f134`, `FLAVOUR=9.14`, installed by `setup.sh` into
  `~/.local/share/ghc-wasm-meta-6900cbe` (no root needed).
  - `wasm32-wasi-ghc` 9.14.1.20261206
  - `wasm32-wasi-cabal` (cabal-install 3.18.2.0)
- Hackage is pinned with `index-state` in `cabal.project`.
- No Workers SDK for Haskell is maintained. The approach follows
  [konn/ghc-wasm-earthly](https://github.com/konn/ghc-wasm-earthly) (JSFFI + `post-link.mjs` glue)
  but with a hand-written WASI shim and no npm dependencies.

## Libraries

| Job | Library |
| --- | --- |
| URL parsing | `network-uri` (`parseURI`) |
| Query parsing | `http-types` (`parseQueryText`), `text` (`Data.Text.Read.decimal`) |
| JSON | `aeson` 2.3.3.0 (`encode`, `object`) |
| RNG | `random` 1.3 (`mkStdGen`, `uniformR`), seeded per request from wasi-libc `getentropy` |
| Time | `time` (`getCurrentTime`, `formatTime "%Y-%m-%dT%H:%M:%S%3QZ"`) |

## Build

```sh
./setup.sh          # once
pnpm run build      # build.sh + cf build
```

`build.sh` runs `wasm32-wasi-cabal build`, copies the linked `hello.wasm` to `dist/`, generates
`dist/ghc_wasm_jsffi.js` with GHC's `post-link.mjs`, copies `src/index.js`, and runs the shared
`wasm-opt` policy. A cold build (aeson and about 40 dependencies) took about 4.5 minutes with `-j2`.

## Wiring

- `src/Main.hs` is linked with `-no-hs-main -optl-mexec-model=reactor` and exports
  `handle :: JSString -> JSString -> IO JSVal` (`foreign export javascript "handle sync"`).
  It routes, builds the body, and creates the `Response` through a JSFFI import
  (`new Response(body, { status, headers })`).
- `src/index.js` statically imports `hello.wasm` (a `WebAssembly.Module`) and instantiates it
  on the first request with `new WebAssembly.Instance`. It provides the `ghc_wasm_jsffi`
  import module from `post-link.mjs` and a minimal `wasi_snapshot_preview1` shim
  (`clock_time_get` → `Date.now()`, `random_get` → `crypto.getRandomValues`, `fd_write` → console,
  args and environ are empty, everything else returns `ENOSYS`). It then calls `_initialize`, which
  also initializes the GHC RTS. The glue only passes `request.method` and `request.url` in.

## wasm-opt

Works with the shared policy and needs no extra flags, because GHC keeps the `target_features` section.
3,488,119 → 1,536,916 bytes.

## Caveats

- The size is dominated by the GHC RTS, `base`, and the aeson dependency tree.
- `clock_time_get` has millisecond resolution because it uses `Date.now()`, and Workers freeze
  `Date.now()` during a request.
- No `-minimal` variant. A bare Haskell build would still contain the RTS.
- Pre-initialization with `wizer` was not tried.
