# workers-test: Wasm bundle size on Cloudflare Workers

Each variant under `langs/` is a Cloudflare Worker that answers every request with
`{"message":"hello world"}` (`content-type: application/json`). The JSON is built inside
WebAssembly with the language's standard (or most common) serializer. The JS glue only
moves bytes between the request, the wasm module and the response.

## Results

Sizes are the upload bundle written by `cf build` (`.cloudflare/output/v1/workers/default/bundle`),
compressed with gzip level 9. Compile time and latency come from the `bench` workflow
(one GitHub Actions job per variant on `ubuntu-latest`); latency is measured against local
`cf dev` (workerd), not production.

<!-- results:start -->
| Variant | gzip (KiB) | raw (KiB) | wasm (KiB) | JS (KiB) | cloc | compile (s) | first (ms) | p50 (ms) | check |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| [c-minimal](langs/c-minimal/) | 0.5 | 0.7 | 0.3 | 0.5 | — | — | — | — | — |
| [rust-minimal](langs/rust-minimal/) | 1.2 | 1.7 | 1.2 | 0.5 | 86 | 7.4 | 84.9 | 8.93 | ok |
| [assemblyscript](langs/assemblyscript/) | 1.3 | 2.4 | 0.6 | 1.8 | 22 | 9.3 | 4522.5 | 29.52 | ok |
| [moonbit](langs/moonbit/) | 7.0 | 12.3 | 11.6 | 0.7 | — | — | — | — | — |
| [c](langs/c/) | 18.2 | 41.2 | 40.2 | 1.0 | — | — | — | — | — |
| [rust](langs/rust/) | 47.8 | 131.8 | 98.8 | 32.9 | 25 | 39.6 | 66.7 | 9.76 | ok |
<!-- results:end -->

## Method

- Every `.wasm` goes through `wasm-opt -Oz --strip-debug --strip-producers` (binaryen 132), see `scripts/opt-wasm.sh`.
- `compile.seconds`: `build.sh` in a fresh copy of the variant's sources, after one warm-up build so that dependency downloads are cached.
- `latency.firstMs`: the first request after `cf dev` is ready (isolate start and wasm instantiation). `p50Ms` / `p95Ms`: 200 sequential requests after 10 warm-up requests.
- `cloc`: the variant's own sources (no lockfiles, READMEs, shared config or vendored libraries).

## Layout

- `langs/<variant>/setup.sh`: installs the pinned toolchain.
- `langs/<variant>/build.sh`: compiles to `dist/index.js` plus `.wasm`; `pnpm run build` then runs `cf build`.
- `scripts/bench.mjs <variant> <port>`: compile time, size, cloc, latency and a response check, merged into `results/<variant>.json`.
- `scripts/check.sh <variant> <port>`: response check only.
- `scripts/report.mjs`: regenerates the table above.

```sh
pnpm install
./langs/rust/setup.sh
bun scripts/bench.mjs rust 8787
bun scripts/report.mjs
```
