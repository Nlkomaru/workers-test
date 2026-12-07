# csharp-minimal

Bare C# variant without a Workers SDK: a NativeAOT-LLVM wasip1 reactor that exports one `[UnmanagedCallersOnly]` function, plus about 40 lines of hand-written JS glue. It uses the same toolchain as `../csharp` (.NET SDK 10.0.404 via mise, `Microsoft.DotNet.ILCompiler.LLVM` 10.0.0-rc.1.26357.1 from `dotnet-experimental`, and WASI SDK 29.0). `setup.sh` installs them.

## Build

```sh
pnpm run build   # build.sh: dotnet publish -c Release, copy to dist/, wasm-opt; then cf build
```

## Wiring

- `HelloCsharpMinimal.csproj` builds a `Library` with `NativeLib=Shared` and forces a plain wasip1 core module: `IlcLlvmTarget=wasm32-unknown-wasip1`, no WIT component, and `IlcExportUnmanagedEntrypoints=true`. This is the same approach that Cloudflare.Workers.Hosting's targets use.
- `Hello.cs` exports `hello()`. It serializes a record with source-generated `System.Text.Json` into a `NativeMemory` buffer and returns `(len << 32) | ptr` as an i64. It also exports `hello_free(ptr)`.
- `index.js` imports `./app.wasm` statically, stubs the WASI preview1 imports (clock, random and environ are implemented; the others return ENOSYS), calls `_initialize` once, and copies the bytes into a `Response` with `content-type: application/json`.

## wasm-opt

Works. `app.wasm` goes from 5,391,037 to 1,425,141 bytes, mostly by stripping debug info.

## Caveats

- Most of the remaining 1.4 MB is the NativeAOT runtime (GC, type system, exception handling) plus System.Text.Json. Dropping the SDK saves only about 0.4 MB.
- NativeAOT-LLVM is experimental.
