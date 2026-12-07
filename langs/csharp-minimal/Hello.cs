using System;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Text.Json.Serialization;

public sealed record Message(string message);

[JsonSerializable(typeof(Message))]
internal partial class AppJsonContext : JsonSerializerContext;

public static unsafe class Exports
{
    // Serializes the response body into a native UTF-8 buffer; returns (length << 32) | pointer.
    [UnmanagedCallersOnly(EntryPoint = "hello")]
    public static long Hello()
    {
        byte[] json = JsonSerializer.SerializeToUtf8Bytes(new Message("hello world"), AppJsonContext.Default.Message);
        byte* buf = (byte*)NativeMemory.Alloc((nuint)json.Length);
        json.CopyTo(new Span<byte>(buf, json.Length));
        return ((long)json.Length << 32) | (uint)(nint)buf;
    }

    [UnmanagedCallersOnly(EntryPoint = "hello_free")]
    public static void Free(byte* ptr) => NativeMemory.Free(ptr);
}
