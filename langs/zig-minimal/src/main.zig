//! wasm32-freestanding entry: the JS glue writes "<METHOD> <URL>" into `input`,
//! calls `handle`, and reads status / content type / body back out of linear memory.
const std = @import("std");
const app = @import("app.zig");

extern "env" fn random_get(ptr: [*]u8, len: usize) void;
extern "env" fn now_ms() f64;

var input: [4096]u8 = undefined;
var heap: [16 * 1024]u8 = undefined;
var res: app.Response = app.notFound();

fn randomBytes(buf: []u8) void {
    random_get(buf.ptr, buf.len);
}

fn nowMs() i64 {
    return @intFromFloat(now_ms());
}

export fn input_ptr() [*]u8 {
    return &input;
}

export fn input_cap() usize {
    return input.len;
}

/// `len` is the full length of "<METHOD> <URL>"; requests longer than `input` get 404.
export fn handle(len: usize) u32 {
    var fba = std.heap.FixedBufferAllocator.init(&heap);
    res = if (len > input.len) app.notFound() else blk: {
        const req = input[0..len];
        const sp = std.mem.indexOfScalar(u8, req, ' ') orelse break :blk app.notFound();
        break :blk app.route(fba.allocator(), req[0..sp], req[sp + 1 ..], .{
            .randomBytes = randomBytes,
            .nowMs = nowMs,
        }) catch .{ .status = 500, .content_type = app.text, .body = "Internal Server Error" };
    };
    return res.status;
}

export fn body_ptr() [*]const u8 {
    return res.body.ptr;
}
export fn body_len() usize {
    return res.body.len;
}
export fn ctype_ptr() [*]const u8 {
    return res.content_type.ptr;
}
export fn ctype_len() usize {
    return res.content_type.len;
}
