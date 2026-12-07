using System.Threading.Tasks;
using System.Text.Json.Serialization;
using Cloudflare.Workers.Hosting;

var builder = WorkerApplication.CreateBuilder();

builder.MapFallback(static _ =>
    Task.FromResult(HttpResponse.Json(new Message("hello world"), AppJsonContext.Default.Message)));

builder.Build().Run();

public sealed record Message(string message);

[JsonSerializable(typeof(Message))]
internal partial class AppJsonContext : JsonSerializerContext;
