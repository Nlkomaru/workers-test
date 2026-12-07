using System;
using System.Globalization;
using System.Text.Json.Serialization;
using System.Threading.Tasks;
using System.Web;
using Cloudflare.Workers.Hosting;

var builder = WorkerApplication.CreateBuilder();

builder.MapGet("/hello", static _ =>
    Task.FromResult(HttpResponse.Json(new Hello("hello world"), AppJsonContext.Default.Hello)));

builder.MapGet("/dice", static context =>
{
    string? raw = HttpUtility.ParseQueryString(context.Request.Uri.Query)["sides"];
    int sides = 6;
    if (raw is not null &&
        (!int.TryParse(raw, NumberStyles.None, CultureInfo.InvariantCulture, out sides) || sides < 1 || sides > 1_000_000))
    {
        return Task.FromResult(HttpResponse.Json(
            new Error("sides must be an integer in 1..=1000000"), AppJsonContext.Default.Error, 400));
    }
    // Random.Shared is seeded lazily from WASI random_get (crypto.getRandomValues).
    int value = Random.Shared.Next(1, sides + 1);
    return Task.FromResult(HttpResponse.Json(new Dice(sides, value), AppJsonContext.Default.Dice));
});

builder.MapGet("/time", static _ =>
    Task.FromResult(HttpResponse.Text(
        DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture))));

builder.MapFallback(static _ => Task.FromResult(HttpResponse.NotFound()));

builder.Build().Run();

public sealed record Hello(string message);
public sealed record Dice(int sides, int value);
public sealed record Error(string error);

[JsonSerializable(typeof(Hello))]
[JsonSerializable(typeof(Dice))]
[JsonSerializable(typeof(Error))]
internal partial class AppJsonContext : JsonSerializerContext;
