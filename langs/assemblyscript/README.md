# AssemblyScript

Implements the endpoints in `../../SPEC.md`: `GET /hello`, `GET /dice?sides=N`, `GET /time`, and 404.

- Toolchain: AssemblyScript `0.28.21` (`asc`, devDependency), binaryen `wasm-opt` 132 (shared).
- SDK: none. There is no Workers SDK for AssemblyScript; this variant uses the compiler's own generated JS bindings plus a few lines of glue. https://github.com/AssemblyScript/assemblyscript

## Build

```sh
pnpm run build   # ./build.sh && cf build
```

`build.sh` runs:

```sh
asc src/index.ts --optimize --shrinkLevel 2 --runtime stub --bindings raw -o dist/hello.wasm
```

- `--runtime stub`: bump allocator that never frees. It is the smallest runtime; see Caveats. `minimal` was not used.
- `--bindings raw`: emits `dist/hello.js` with only `instantiate(module, imports)`. It calls `WebAssembly.instantiate(module, ...)` on a pre-compiled `WebAssembly.Module`, so it works on Workers as is. (`--bindings esm` would add top-level loading code, so it is not used.)

## Wiring

`src/worker.js` (copied to `dist/index.js`) imports the module with `import mod from "./hello.wasm"`. On the first request it runs `await instantiate(mod)`, never at global scope. Each request calls `handle(request.method, request.url)`. That export returns an AS class `Res { status, contentType, body }`, which the generated binding lifts to a plain JS object, and the glue wraps it in a `Response`.

## Which library does what (all inside wasm)

| Job | How |
| --- | --- |
| Routing / URL split | Hand-written with AS `String` ops (`indexOf`, `substring`). AS has no URL parser. |
| Query parsing | `String#split("&")` plus std `decodeURIComponent`. `sides` is validated as 1-7 ASCII digits, then `I32.parseInt` and a range check. |
| JSON | Hand-built by string concatenation. AS has no standard JSON library. |
| RNG | std `Math.random` (xoroshiro128+). It is seeded on its first call, inside a request, through the `env.seed` import. The generated binding implements that import as `Date.now() * Math.random()` on the host. |
| Time | std `Date.now()` (the `Date.now` host import) and `Date#toISOString()`, which gives `YYYY-MM-DDTHH:MM:SS.sssZ`. |

A maintained third-party serializer, [json-as](https://github.com/JairusSW/json-as), exists. It is not used because it needs an npm install and a compiler transform.

## wasm-opt

Works with `WASM_OPT_FLAGS="--enable-bulk-memory --enable-sign-ext --enable-nontrapping-float-to-int --enable-mutable-globals"`. asc emits `memory.copy` (bulk memory is on by default), so without the flags wasm-opt fails validation. It saves very little (7154 B to 7108 B), because `asc --optimize` already runs binaryen.

## Caveats

- The generated JS binding (string lowering and lifting, record lifting, host imports) is about 4 KB raw, compared with about 7 KB of wasm.
- The `env.abort` import stays. It is only reached on a trap, such as out of memory.
- `--runtime stub` never frees memory, so memory grows with every request. A long-lived isolate would eventually hit the 128 MB limit and trap. Use `--runtime minimal` or `incremental` if that matters (both are larger).
- The RNG seed's entropy comes from the host's `Math.random`, not `crypto.getRandomValues`. The binding's own `seed` shadows anything passed in `imports.env`.
