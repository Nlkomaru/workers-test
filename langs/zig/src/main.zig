const std = @import("std");
const workers = @import("workers-zig");

pub fn fetch(_: *workers.Request, env: *workers.Env, _: *workers.Context) !workers.Response {
    const body = try std.json.Stringify.valueAlloc(env.allocator, .{ .message = "hello world" }, .{});
    return workers.Response.json(body);
}
