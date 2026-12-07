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
| [c-minimal](langs/c-minimal/) | 1.9 | 3.1 | 2.0 | 1.1 | 145 | 0.9 | 16.5 | 3.22 | ok |
| [rust-minimal](langs/rust-minimal/) | 4.1 | 7.2 | 6.0 | 1.2 | 86 | 7.4 | 84.9 | 8.93 | ok |
| [assemblyscript](langs/assemblyscript/) | 5.3 | 11.1 | 6.9 | 4.2 | 22 | 9.3 | 4522.5 | 29.52 | ok |
| [zig-minimal](langs/zig-minimal/) | 6.6 | 13.6 | 12.3 | 1.3 | — | — | — | — | — |
| [kotlin-minimal](langs/kotlin-minimal/) | 9.5 | 20.9 | 14.6 | 6.3 | — | — | — | — | — |
| [moonbit](langs/moonbit/) | 11.9 | 23.4 | 22.2 | 1.2 | — | — | — | — | — |
| [c](langs/c/) | 22.5 | 49.5 | 48.0 | 1.5 | — | — | — | — | — |
| [java](langs/java/) | 24.7 | 66.5 | 62.6 | 3.9 | — | — | — | — | — |
| [zig](langs/zig/) | 25.7 | 107.4 | 15.5 | 91.9 | — | — | — | — | — |
| [dart-minimal](langs/dart-minimal/) | 30.2 | 77.1 | 68.4 | 8.7 | — | — | — | — | — |
| [dart](langs/dart/) | 45.7 | 116.9 | 101.0 | 15.8 | — | — | — | — | — |
| [kotlin](langs/kotlin/) | 58.4 | 157.9 | 147.5 | 10.3 | — | — | — | — | — |
| [rust](langs/rust/) | 130.4 | 327.2 | 293.9 | 33.4 | 25 | 39.6 | 66.7 | 9.76 | ok |
| [lean](langs/lean/) | 229.4 | 932.5 | 858.6 | 73.9 | — | — | — | — | — |
| [javy-dynamic](langs/javy-dynamic/) | 500.0 | 1310.9 | 1307.4 | 3.5 | — | — | — | — | — |
| [javy](langs/javy/) | 526.1 | 1326.9 | 1323.6 | 3.3 | — | — | — | — | — |
| [csharp-minimal](langs/csharp-minimal/) | 543.9 | 1427.9 | 1425.7 | 2.2 | — | — | — | — | — |
| [tinygo](langs/tinygo/) | 548.2 | 1483.1 | 1461.7 | 21.4 | — | — | — | — | — |
| [csharp](langs/csharp/) | 861.0 | 2351.5 | 2336.3 | 15.2 | — | — | — | — | — |
| [go](langs/go/) | 1903.6 | 6383.5 | 6361.3 | 22.2 | — | — | — | — | — |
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
