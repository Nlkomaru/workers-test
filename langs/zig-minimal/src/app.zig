//! Endpoint logic shared by the `zig` and `zig-minimal` variants (keep both copies identical).
//! Everything here uses only the Zig standard library: std.Uri, std.json, std.Random, std.time.epoch.
const std = @import("std");
const Allocator = std.mem.Allocator;

pub const json = "application/json";
pub const text = "text/plain; charset=utf-8";

pub const Response = struct {
    status: u16,
    content_type: []const u8,
    body: []const u8,
};

/// Host capabilities, called lazily inside the request.
pub const Host = struct {
    /// Fill `buf` with entropy (crypto.getRandomValues on the host).
    randomBytes: *const fn (buf: []u8) void,
    /// Milliseconds since the Unix epoch (Date.now() on the host).
    nowMs: *const fn () i64,
};

/// Route a full request URL (e.g. `http://host/dice?sides=6`).
pub fn route(gpa: Allocator, method: []const u8, url: []const u8, host: Host) !Response {
    const uri = std.Uri.parse(url) catch return notFound();
    if (!std.mem.eql(u8, method, "GET")) return notFound();
    const path = try uri.path.toRawMaybeAlloc(gpa);
    if (std.mem.eql(u8, path, "/hello")) return hello(gpa);
    if (std.mem.eql(u8, path, "/dice")) return dice(gpa, uri, host);
    if (std.mem.eql(u8, path, "/time")) return time(gpa, host);
    return notFound();
}

pub fn notFound() Response {
    return .{ .status = 404, .content_type = text, .body = "Not Found" };
}

pub fn hello(gpa: Allocator) !Response {
    return jsonResponse(gpa, 200, .{ .message = "hello world" });
}

pub fn dice(gpa: Allocator, uri: std.Uri, host: Host) !Response {
    const sides = parseSides(gpa, uri) catch |e| switch (e) {
        error.Invalid => return jsonResponse(gpa, 400, .{
            .@"error" = "sides must be a decimal integer in 1..=1000000",
        }),
        else => |other| return other,
    };
    var seed: [8]u8 = undefined;
    host.randomBytes(&seed);
    var prng = std.Random.DefaultPrng.init(std.mem.readInt(u64, &seed, .little));
    const value = prng.random().intRangeAtMost(u32, 1, sides);
    return jsonResponse(gpa, 200, .{ .sides = sides, .value = value });
}

fn parseSides(gpa: Allocator, uri: std.Uri) (Allocator.Error || error{Invalid})!u32 {
    const query = if (uri.query) |q| try q.toRawMaybeAlloc(gpa) else return 6;
    var pairs = std.mem.splitScalar(u8, query, '&');
    while (pairs.next()) |pair| {
        var kv = std.mem.splitScalar(u8, pair, '=');
        if (!std.mem.eql(u8, kv.first(), "sides")) continue;
        const raw = kv.rest();
        // parseInt also accepts '+' and '_', so require plain decimal digits.
        if (raw.len == 0) return error.Invalid;
        for (raw) |c| if (!std.ascii.isDigit(c)) return error.Invalid;
        const n = std.fmt.parseInt(u32, raw, 10) catch return error.Invalid;
        if (n < 1 or n > 1_000_000) return error.Invalid;
        return n;
    }
    return 6;
}

pub fn time(gpa: Allocator, host: Host) !Response {
    const ms: u64 = @intCast(host.nowMs());
    const es: std.time.epoch.EpochSeconds = .{ .secs = ms / 1000 };
    const yd = es.getEpochDay().calculateYearDay();
    const md = yd.calculateMonthDay();
    const ds = es.getDaySeconds();
    const body = try std.fmt.allocPrint(gpa, "{d:0>4}-{d:0>2}-{d:0>2}T{d:0>2}:{d:0>2}:{d:0>2}.{d:0>3}Z", .{
        yd.year,                   md.month.numeric(),        md.day_index + 1,
        ds.getHoursIntoDay(),      ds.getMinutesIntoHour(),   ds.getSecondsIntoMinute(),
        ms % 1000,
    });
    return .{ .status = 200, .content_type = text, .body = body };
}

fn jsonResponse(gpa: Allocator, status: u16, value: anytype) !Response {
    return .{ .status = status, .content_type = json, .body = try std.json.Stringify.valueAlloc(gpa, value, .{}) };
}
