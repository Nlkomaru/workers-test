# csharp

C# worker built with [Cloudflare.Workers.Hosting](https://github.com/nenoNaninu/cloudflare-workers-dotnet) (NuGet 0.4.0), a Minimal-API-style Workers SDK for .NET. The code is compiled ahead of time to WebAssembly with the experimental NativeAOT-LLVM compiler. This is real NativeAOT: no IL interpreter, no Mono runtime, and no managed assemblies ship with the worker.

## Toolchain

- .NET SDK 10.0.404, installed with `mise install dotnet@10.0.404` (into `~/.local/share/mise`)
- `Microsoft.DotNet.ILCompiler.LLVM` 10.0.0-rc.1.26357.1, from the `dotnet-experimental` feed (see `nuget.config`)
- WASI SDK 29.0, unpacked into `~/.cache/wasi-sdk/` (override the location with `WASI_SDK_PATH`)
- `setup.sh` installs both and does nothing if they are already installed. `build.sh` runs it when either one is missing.

## Build

```sh
pnpm run build   # build.sh: dotnet publish -c Release, copy to dist/, wasm-opt; then cf build
```

## Wiring

The SDK's MSBuild targets build the app as a wasip1 reactor (`NativeLib=Shared`, `IlcLlvmTarget=wasm32-unknown-wasip1`) that exports `cf_fetch` and related functions. Publishing copies the SDK's `worker-shim.js` to `index.js` next to `app.wasm`. The shim imports `./app.wasm` statically, instantiates it with `new WebAssembly.Instance`, provides a small WASI preview1 surface plus a `cf` JS-handle interop namespace, and bridges `fetch` to `cf_fetch`. `Program.cs` maps a fallback route that serializes a record with source-generated `System.Text.Json` (`HttpResponse.Json(value, AppJsonContext.Default.Message)`).

## wasm-opt

Works. `wasm-opt -Oz --strip-debug --strip-producers` shrinks `app.wasm` from 6,744,182 to 1,824,299 bytes. Most of that drop is DWARF debug info from the NativeAOT-LLVM output.

## Caveats

- NativeAOT-LLVM is experimental and is not published on nuget.org.
- The response content type is `application/json; charset=utf-8`, the SDK default.
- `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1` is set in `build.sh` so the SDK runs on hosts without libicu (for example, NixOS). The worker itself uses `InvariantGlobalization`.
- Size settings in the csproj: `OptimizationPreference=Size`, `UseSystemResourceKeys`, and stack-trace, debugger and EventSource support disabled. The SDK pulls in Microsoft.Extensions.DependencyInjection, and the runtime (GC, type system, async) accounts for most of the size. `../csharp-minimal` shows the size without the SDK.
