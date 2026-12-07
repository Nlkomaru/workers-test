# Endpoint spec

Every variant implements the same three endpoints. The worker sees paths without any prefix
(the `multi-lang` router strips `/lang/<variant>`). Only `GET` needs to be supported.

| Request | Status | Content-Type | Body |
| --- | --- | --- | --- |
| `GET /hello` | 200 | `application/json` | `{"message":"hello world"}` |
| `GET /dice` | 200 | `application/json` | `{"sides":6,"value":V}`, `V` uniformly random in `1..=6` |
| `GET /dice?sides=N` | 200 | `application/json` | `{"sides":N,"value":V}`, `V` in `1..=N` |
| `GET /dice?sides=<invalid>` | 400 | `application/json` | `{"error":"<message>"}` |
| `GET /time` | 200 | `text/plain; charset=utf-8` | current UTC time, `YYYY-MM-DDTHH:MM:SS.sssZ` (no newline) |
| anything else | 404 | any | any |

- `sides` must be a decimal integer in `1..=1000000`. Anything else (empty, `abc`, `0`, `-1`, `1.5`, `1000001`) is invalid.
- Routing, query parsing, JSON encoding, random numbers and time formatting happen inside wasm, using the
  language's standard (or most common) libraries where they exist: URL/query parser, JSON serializer,
  RNG, date/time formatter. The JS glue only passes the method and URL in and the status, content type
  and body out. Workers SDK variants (workers-rs, workers-go, …) may use the SDK's request/response types.
- Entropy and the clock come from the host (WASI `random_get` / `clock_time_get` backed by
  `crypto.getRandomValues` / `Date.now()`, or equivalent imports). Workers forbid random values and
  timers at global scope, so seed/instantiate lazily inside the request.
- `scripts/check.sh <variant> <port>` verifies all of this against `cf dev`.
