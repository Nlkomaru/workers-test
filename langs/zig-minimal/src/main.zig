const std = @import("std");

var heap: [256]u8 = undefined;
var body: []u8 = &.{};

/// Serialize the response body with std.json into a fixed buffer.
/// Returns the body length; the pointer is available via `body_ptr`.
export fn respond() usize {
    var fba = std.heap.FixedBufferAllocator.init(&heap);
    body = std.json.Stringify.valueAlloc(fba.allocator(), .{ .message = "hello world" }, .{}) catch return 0;
    return body.len;
}

export fn body_ptr() [*]const u8 {
    return body.ptr;
}
