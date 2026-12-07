# AssemblyScript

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

- `--runtime stub`: bump allocator, never frees (smallest; fine for a stateless response). `minimal` was not used.
- `--bindings raw`: emits `dist/hello.js` with only `instantiate(module, imports)`. It calls `WebAssembly.instantiate(module, ...)` on a pre-compiled `WebAssembly.Module`, so it works on Workers as is. (`--bindings esm` would add top-level loading code, so it is not used.)

## Wiring

`src/worker.js` (copied to `dist/index.js`) does `import mod from "./hello.wasm"`, `await instantiate(mod)` at top level, and returns `new Response(wasm.body(), { headers: { "content-type": "application/json" } })`. The generated binding lifts the returned AS `string` (UTF-16 in linear memory) to a JS string.

## JSON

AssemblyScript has no standard JSON library. The body is built inside wasm by string concatenation (`'{"message":"' + message + '"}'`). A third-party serializer, [json-as](https://github.com/JairusSW/json-as), exists and is maintained. It is not used because it needs an npm install and a compiler transform.

## wasm-opt

Works with `WASM_OPT_FLAGS="--enable-bulk-memory --enable-sign-ext --enable-nontrapping-float-to-int --enable-mutable-globals"`. asc emits `memory.copy` (bulk memory is on by default), so without the flags wasm-opt fails validation. Size is unchanged (629 B before and after), because `asc --optimize` already runs binaryen.

## Caveats

- Most of the bundle is the generated JS binding (abort import and string lifting), not the wasm.
- The `env.abort` import stays. It is only reached on a trap, such as out of memory.
