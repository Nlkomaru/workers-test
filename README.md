# workers-test: Wasm bundle size on Cloudflare Workers

Each variant under `langs/` is a Cloudflare Worker that answers every request with
the endpoints in [SPEC.md](SPEC.md) (`/hello`, `/dice?sides=N`, `/time`). Routing, query parsing,
JSON, random numbers and time formatting run inside WebAssembly with the language's standard (or
most common) libraries. The JS glue only moves the URL in and the status, content type and body out.

Live: <https://multi-lang.nikomaru.workers.dev> serves the docs (charts) and every variant under
`/lang/<variant>/hello`, `/lang/<variant>/dice?sides=N` and `/lang/<variant>/time` (see [SPEC.md](SPEC.md)).
All variants ship in one Worker (`deploy/`) and are imported lazily; sizes below are still measured per variant.

## Results

Sizes are the upload bundle written by `cf build` (`.cloudflare/output/v1/workers/default/bundle`),
compressed with gzip level 9. Compile time and latency come from the `bench` workflow
(one GitHub Actions job per variant on `ubuntu-latest`); latency is measured against local
`cf dev` (workerd), not production.

<!-- results:start -->
| Variant | gzip (KiB) | raw (KiB) | wasm (KiB) | JS (KiB) | cloc | compile (s) | first (ms) | p50 (ms) | check |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| [zig](langs/zig/) | 25.7 | 107.4 | 15.5 | 91.9 | 144 | 5.9 | 15.5 | 1.98 | ok |
| [dart](langs/dart/) | 45.7 | 116.9 | 101.0 | 15.8 | 93 | 5.9 | 19.7 | 2.22 | ok |
| [rust](langs/rust/) | 102.4 | 267.1 | 229.6 | 37.5 | 93 | 60.2 | 18.7 | 2.88 | ok |
| [java](langs/java/) | 163.4 | 521.3 | 480.0 | 41.3 | 96 | 27.8 | 16.6 | 2.49 | ok |
| [lean](langs/lean/) | 230.2 | 937.4 | 863.5 | 73.9 | 79 | 40.0 | 26.0 | 3.06 | ok |
| [kotlin](langs/kotlin/) | 364.2 | 1255.6 | 796.6 | 459.0 | 306 | 53.4 | 54.9 | 3.12 | ok |
| [tinygo](langs/tinygo/) | 565.1 | 1530.5 | 1509.0 | 21.5 | 79 | 37.7 | 26.5 | 3.90 | ok |
| [haskell](langs/haskell/) | 580.3 | 1450.0 | 1423.4 | 26.7 | 93 | 19.4 | 28.5 | 2.25 | ok |
| [csharp](langs/csharp/) | 861.0 | 2351.5 | 2336.3 | 15.2 | 108 | 52.6 | 56.6 | 2.67 | ok |
| [go](langs/go/) | 1950.3 | 6541.9 | 6519.7 | 22.2 | 76 | 42.6 | 49.7 | 8.27 | ok |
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
- `deploy/`: the combined `multi-lang` Worker (docs as static assets + a router over every `langs/*/dist`).
- `docs/`: the docs site (fumadocs + TanStack Start), with charts built from `results/*.json`.

```sh
pnpm install
./langs/rust/setup.sh
bun scripts/bench.mjs rust 8787
bun scripts/report.mjs
```
