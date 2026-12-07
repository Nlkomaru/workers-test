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

The SDK's MSBuild targets build the app as a wasip1 reactor (`NativeLib=Shared`, `IlcLlvmTarget=wasm32-unknown-wasip1`) that exports `cf_fetch` and related functions. Publishing copies the SDK's `worker-shim.js` to `index.js` next to `app.wasm`. The shim imports `./app.wasm` statically, instantiates it with `new WebAssembly.Instance`, provides a small WASI preview1 surface plus a `cf` JS-handle interop namespace, and bridges `fetch` to `cf_fetch`. `Program.cs` implements SPEC.md inside wasm:

| Job | Library |
| --- | --- |
| Routing | SDK router (`MapGet("/hello")`, `MapGet("/dice")`, `MapGet("/time")`, `MapFallback` -> 404) |
| Query parsing | `System.Web.HttpUtility.ParseQueryString(Request.Uri.Query)`; `sides` is validated with `int.TryParse(NumberStyles.None)` and a range check |
| JSON | `System.Text.Json`, source-generated (`AppJsonContext`) |
| RNG | `Random.Shared`, seeded lazily from WASI `random_get` (the shim implements it with `crypto.getRandomValues`) |
| Time | `DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", InvariantCulture)`; the clock comes from WASI `clock_time_get` (`Date.now()`) |

## wasm-opt

Works. `wasm-opt -Oz --strip-debug --strip-producers` shrinks `app.wasm` from 7,914,428 to 2,392,363 bytes. In the hello-only version it went from 6,744,182 to 1,824,299 bytes. Most of that drop is DWARF debug info from the NativeAOT-LLVM output.

## Caveats

- NativeAOT-LLVM is experimental and is not published on nuget.org.
- The SDK has no query helper, so `HttpUtility` and `Uri` (plus culture-aware number and date formatting) add about 0.57 MB compared with the hello-only build.
- `wasm-ld` warns about the undefined symbol `gai_strerror` (from `libSystem.Native.a`). The warning is harmless because that path is never called.
- `build.sh` runs `dotnet publish` under `nice -n 19` with `-m:2` to keep the local machine responsive.
- The response content type is `application/json; charset=utf-8`, the SDK default.
- `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1` is set in `build.sh` so the SDK runs on hosts without libicu (for example, NixOS). The worker itself uses `InvariantGlobalization`.
- Size settings in the csproj: `OptimizationPreference=Size`, `UseSystemResourceKeys`, and stack-trace, debugger and EventSource support disabled. The SDK pulls in Microsoft.Extensions.DependencyInjection, and the runtime (GC, type system, async) accounts for most of the size. `../csharp-minimal` shows the size without the SDK.
