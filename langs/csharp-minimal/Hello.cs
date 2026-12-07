using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

public sealed record Hello(string message);
public sealed record Dice(int sides, int value);
public sealed record Error(string error);

[JsonSerializable(typeof(Hello))]
[JsonSerializable(typeof(Dice))]
[JsonSerializable(typeof(Error))]
internal partial class AppJsonContext : JsonSerializerContext;

public static unsafe class Exports
{
    [UnmanagedCallersOnly(EntryPoint = "alloc")]
    public static byte* Alloc(int len) => (byte*)NativeMemory.Alloc((nuint)len);

    [UnmanagedCallersOnly(EntryPoint = "dealloc")]
    public static void Dealloc(byte* ptr) => NativeMemory.Free(ptr);

    // Input: UTF-8 "METHOD URL". Output: a native buffer "STATUS\nCONTENT-TYPE\nBODY",
    // returned as (length << 32) | pointer. Free it with dealloc.
    [UnmanagedCallersOnly(EntryPoint = "handle")]
    public static long Handle(byte* req, int reqLen)
    {
        string request = Encoding.UTF8.GetString(req, reqLen);
        var (status, contentType, body) = Route(request);
        byte[] head = Encoding.UTF8.GetBytes($"{status}\n{contentType}\n");
        int total = head.Length + body.Length;
        byte* buf = (byte*)NativeMemory.Alloc((nuint)total);
        head.CopyTo(new Span<byte>(buf, head.Length));
        body.CopyTo(new Span<byte>(buf + head.Length, body.Length));
        return ((long)total << 32) | (uint)(nint)buf;
    }

    const string Json = "application/json";

    static (int, string, byte[]) Route(string request)
    {
        int space = request.IndexOf(' ');
        string method = request[..space];
        string url = request[(space + 1)..];

        // Hand-written URL split: skip "scheme://authority", then path ? query # fragment.
        int start = url.IndexOf("://", StringComparison.Ordinal);
        start = start < 0 ? 0 : url.IndexOf('/', start + 3);
        string rest = start < 0 ? "/" : url[start..];
        int hash = rest.IndexOf('#');
        if (hash >= 0) rest = rest[..hash];
        int q = rest.IndexOf('?');
        string path = q < 0 ? rest : rest[..q];
        string query = q < 0 ? "" : rest[(q + 1)..];

        if (method != "GET") return (404, "text/plain", Encoding.UTF8.GetBytes("Not Found"));
        switch (path)
        {
            case "/hello":
                return (200, Json, JsonSerializer.SerializeToUtf8Bytes(new Hello("hello world"), AppJsonContext.Default.Hello));
            case "/dice":
                string? raw = QueryValue(query, "sides");
                int sides = 6;
                if (raw is not null && !TryParseSides(raw, out sides))
                    return (400, Json, JsonSerializer.SerializeToUtf8Bytes(
                        new Error("sides must be an integer in 1..=1000000"), AppJsonContext.Default.Error));
                // Random.Shared is seeded lazily from WASI random_get (crypto.getRandomValues).
                int value = Random.Shared.Next(1, sides + 1);
                return (200, Json, JsonSerializer.SerializeToUtf8Bytes(new Dice(sides, value), AppJsonContext.Default.Dice));
            case "/time":
                return (200, "text/plain; charset=utf-8", FormatTime(DateTime.UtcNow));
            default:
                return (404, "text/plain", Encoding.UTF8.GetBytes("Not Found"));
        }
    }

    // First value for key in "a=1&b=2" (no percent-decoding; valid values are plain digits).
    static string? QueryValue(string query, string key)
    {
        foreach (string pair in query.Split('&'))
        {
            int eq = pair.IndexOf('=');
            string k = eq < 0 ? pair : pair[..eq];
            if (k == key) return eq < 0 ? "" : pair[(eq + 1)..];
        }
        return null;
    }

    static bool TryParseSides(string s, out int value)
    {
        value = 0;
        if (s.Length is 0 or > 7) return false;
        foreach (char c in s)
        {
            if (c is < '0' or > '9') return false;
            value = value * 10 + (c - '0');
        }
        return value is >= 1 and <= 1_000_000;
    }

    // YYYY-MM-DDTHH:MM:SS.sssZ, formatted by hand.
    static byte[] FormatTime(DateTime t)
    {
        byte[] b = new byte[24];
        void Put(int pos, int v, int digits)
        {
            for (int i = digits - 1; i >= 0; i--) { b[pos + i] = (byte)('0' + v % 10); v /= 10; }
        }
        Put(0, t.Year, 4); b[4] = (byte)'-';
        Put(5, t.Month, 2); b[7] = (byte)'-';
        Put(8, t.Day, 2); b[10] = (byte)'T';
        Put(11, t.Hour, 2); b[13] = (byte)':';
        Put(14, t.Minute, 2); b[16] = (byte)':';
        Put(17, t.Second, 2); b[19] = (byte)'.';
        Put(20, t.Millisecond, 3); b[23] = (byte)'Z';
        return b;
    }
}
