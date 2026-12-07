//! workers-zig entry: routing via the SDK's Router, endpoint logic in app.zig (std only).
//! Entropy and time come from WASI random_get / clock_time_get, which the SDK's shim backs
//! with crypto.getRandomValues / Date.now().
const std = @import("std");
const workers = @import("workers-zig");
const app = @import("app.zig");
const wasi = std.os.wasi;

const Request = workers.Request;
const Env = workers.Env;
const Context = workers.Context;
const Params = workers.Router.Params;

fn randomBytes(buf: []u8) void {
    _ = wasi.random_get(buf.ptr, buf.len);
}

fn nowMs() i64 {
    var ns: wasi.timestamp_t = 0;
    _ = wasi.clock_time_get(.REALTIME, 1, &ns);
    return @intCast(ns / std.time.ns_per_ms);
}

const host: app.Host = .{ .randomBytes = randomBytes, .nowMs = nowMs };

pub fn fetch(request: *Request, env: *Env, ctx: *Context) !workers.Response {
    return workers.Router.serve(request, env, ctx, &.{
        workers.Router.get("/hello", handleHello),
        workers.Router.get("/dice", handleDice),
        workers.Router.get("/time", handleTime),
    }) orelse toResponse(app.notFound());
}

fn handleHello(_: *Request, env: *Env, _: *Context, _: *Params) !workers.Response {
    return toResponse(try app.hello(env.allocator));
}

fn handleDice(request: *Request, env: *Env, _: *Context, _: *Params) !workers.Response {
    const uri = try std.Uri.parse(try request.url());
    return toResponse(try app.dice(env.allocator, uri, host));
}

fn handleTime(_: *Request, env: *Env, _: *Context, _: *Params) !workers.Response {
    return toResponse(try app.time(env.allocator, host));
}

fn toResponse(r: app.Response) workers.Response {
    var resp = workers.Response.new();
    resp.setStatus(@enumFromInt(r.status));
    resp.setHeader("content-type", r.content_type);
    resp.setBody(r.body);
    return resp;
}
