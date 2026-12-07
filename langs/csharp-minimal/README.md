# csharp-minimal

Bare C# variant without a Workers SDK: a NativeAOT-LLVM wasip1 reactor that exports one `[UnmanagedCallersOnly]` function, plus about 40 lines of hand-written JS glue. It uses the same toolchain as `../csharp` (.NET SDK 10.0.404 via mise, `Microsoft.DotNet.ILCompiler.LLVM` 10.0.0-rc.1.26357.1 from `dotnet-experimental`, and WASI SDK 29.0). `setup.sh` installs them.

## Build

```sh
pnpm run build   # build.sh: dotnet publish -c Release, copy to dist/, wasm-opt; then cf build
```

## Wiring

- `HelloCsharpMinimal.csproj` builds a `Library` with `NativeLib=Shared` and forces a plain wasip1 core module: `IlcLlvmTarget=wasm32-unknown-wasip1`, no WIT component, and `IlcExportUnmanagedEntrypoints=true`. This is the same approach that Cloudflare.Workers.Hosting's targets use.
- `Hello.cs` exports `alloc` / `dealloc` (`NativeMemory`) and `handle(ptr, len)`. `handle` takes the UTF-8 string `"METHOD URL"` and returns a native buffer `"STATUS\nCONTENT-TYPE\nBODY"` as `(len << 32) | ptr`.
- `index.js` imports `./app.wasm` statically and stubs the WASI preview1 imports. `clock_time_get` (`Date.now()`), `random_get` (`crypto.getRandomValues`) and environ are implemented; the others return ENOSYS. The glue instantiates the module lazily on the first request, calls `_initialize`, passes the method and URL in, and builds a `Response` from the status, content type and body.

| Job | Implementation |
| --- | --- |
| Routing | Hand-written path switch in C# |
| Query parsing | Hand-written URL split and `&`/`=` scan (no percent-decoding) plus a digit-only `1..=1000000` check |
| JSON | `System.Text.Json`, source-generated (`AppJsonContext`) |
| RNG | `Random.Shared`, seeded lazily from WASI `random_get` |
| Time | `DateTime.UtcNow` (WASI `clock_time_get`), formatted by hand as `YYYY-MM-DDTHH:MM:SS.sssZ` |

## wasm-opt

Works. `app.wasm` goes from 5,527,474 to 1,459,941 bytes, mostly by stripping debug info.

## Caveats

- Most of the remaining 1.4 MB is the NativeAOT runtime (GC, type system, exception handling) plus System.Text.Json. Dropping the SDK and the culture-aware formatting and `Uri` code saves about 0.9 MB compared with `../csharp`.
- NativeAOT-LLVM is experimental.
- Query values are not percent-decoded (`sides=%31` is rejected).
- `build.sh` runs `dotnet publish` under `nice -n 19` with `-m:2`.
