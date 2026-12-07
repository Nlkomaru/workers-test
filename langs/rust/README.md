# rust (axum on workers-rs)

- Toolchain: Rust stable, `wasm32-unknown-unknown`, `worker-build` 0.9.0 (wasm-bindgen glue).
- SDK: [workers-rs](https://github.com/cloudflare/workers-rs) `worker` 0.9.0 with the `http` feature, so
  `#[event(fetch)]` receives an `http::Request` and returns an `http::Response`.
- Framework: [axum](https://github.com/tokio-rs/axum) 0.8 (`default-features = false`, `json` + `query`).
  The request is passed to an axum `Router` through `tower_service::Service::call`, as in the
  workers-rs `examples/axum`.

| Job | Library |
| --- | --- |
| Routing, 404 fallback | axum `Router` |
| Query parsing | axum `Query` (serde_urlencoded), then explicit `u32` range check (400 JSON on invalid) |
| JSON | axum `Json` (serde_json) |
| RNG | rand 0.10 (`getrandom` `wasm_js` -> `crypto.getRandomValues`) |
| Time | chrono 0.4 (`wasmbind` -> `Date.now()`) |

Build: `pnpm run build` (runs `build.sh`: `worker-build --release`, copy `build/` to `dist/`, then
`scripts/opt-wasm.sh dist`). `setup.sh` installs the wasm target and pinned worker-build.

wasm-opt: works (worker-build also runs its own wasm-opt pass first).

Caveats: non-GET methods on known paths get axum's 405 (SPEC only requires GET). `sides` is
deserialized as `Option<String>` and validated by hand, so all SPEC cases return the 400 JSON; only a
malformed query (duplicate `sides=`, invalid UTF-8 escape) hits axum's default plain-text 400 rejection.
