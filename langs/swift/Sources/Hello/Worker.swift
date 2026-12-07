// Embedded Swift worker. The JS glue writes the method and URL into linear
// memory, calls `handle`, then reads status / content type / body back.
import WASILibc

nonisolated(unsafe) var inBuf: [UInt8] = []
nonisolated(unsafe) var outBody: [UInt8] = []
nonisolated(unsafe) var outType: [UInt8] = []

@_expose(wasm, "alloc")
@_cdecl("alloc")
func alloc(_ len: Int32) -> UnsafeMutablePointer<UInt8> {
  inBuf = [UInt8](repeating: 0, count: Int(len))
  return inBuf.withUnsafeMutableBufferPointer { $0.baseAddress! }
}

@_expose(wasm, "body_ptr") @_cdecl("body_ptr")
func bodyPtr() -> UnsafePointer<UInt8> { outBody.withUnsafeBufferPointer { $0.baseAddress! } }
@_expose(wasm, "body_len") @_cdecl("body_len")
func bodyLen() -> Int32 { Int32(outBody.count) }
@_expose(wasm, "type_ptr") @_cdecl("type_ptr")
func typePtr() -> UnsafePointer<UInt8> { outType.withUnsafeBufferPointer { $0.baseAddress! } }
@_expose(wasm, "type_len") @_cdecl("type_len")
func typeLen() -> Int32 { Int32(outType.count) }

/// inBuf holds "<METHOD> <URL>". Returns the HTTP status.
@_expose(wasm, "handle")
@_cdecl("handle")
func handle() -> Int32 {
  let (status, type, body) = route()
  outType = Array(type.utf8)
  outBody = Array(body.utf8)
  return Int32(status)
}

let json = "application/json"
typealias Bytes = ArraySlice<UInt8>

// Routing works on UTF-8 bytes: String/Substring equality in Embedded Swift
// pulls in the Unicode normalization tables (~+100 KB), which we avoid.
func route() -> (Int, String, String) {
  let bytes = Bytes(inBuf)
  guard let sp = bytes.firstIndex(of: UInt8(ascii: " ")) else { return (400, "text/plain", "bad request") }
  let (path, query) = splitURL(bytes[(sp + 1)...])
  guard bytes[..<sp].elementsEqual("GET".utf8) else { return (405, "text/plain", "method not allowed") }
  if path.elementsEqual("/hello".utf8) {
    // Embedded Swift has no Foundation/Codable JSON encoder: hand-written JSON.
    return (200, json, #"{"message":"hello world"}"#)
  }
  if path.elementsEqual("/dice".utf8) {
    var sides = 6
    if let raw = queryParam(query, "sides") {
      guard let n = Int(String(decoding: raw, as: UTF8.self)), (1...1_000_000).contains(n) else {
        return (400, json, #"{"error":"sides must be an integer in 1..=1000000"}"#)
      }
      sides = n
    }
    let value = Int.random(in: 1...sides)  // SystemRandomNumberGenerator -> WASI random_get
    return (200, json, #"{"sides":\#(sides),"value":\#(value)}"#)
  }
  if path.elementsEqual("/time".utf8) {
    return (200, "text/plain; charset=utf-8", nowISO8601())
  }
  return (404, "text/plain", "not found")
}

/// "http://host:port/path?query#frag" -> ("/path", "query")
func splitURL(_ url: Bytes) -> (Bytes, Bytes) {
  var rest = url
  if let c = rest.firstIndex(of: UInt8(ascii: ":")), rest[c...].starts(with: "://".utf8) {
    rest = rest[(c + 3)...]
  }
  rest = rest.firstIndex(of: UInt8(ascii: "/")).map { rest[$0...] } ?? Bytes("/".utf8)
  if let h = rest.firstIndex(of: UInt8(ascii: "#")) { rest = rest[..<h] }
  guard let q = rest.firstIndex(of: UInt8(ascii: "?")) else { return (rest, []) }
  return (rest[..<q], rest[(q + 1)...])
}

/// First value of `name` in an application/x-www-form-urlencoded query (no percent-decoding).
func queryParam(_ query: Bytes, _ name: String) -> Bytes? {
  for pair in query.split(separator: UInt8(ascii: "&"), omittingEmptySubsequences: false) {
    let kv = pair.split(separator: UInt8(ascii: "="), maxSplits: 1, omittingEmptySubsequences: false)
    if kv[0].elementsEqual(name.utf8) { return kv.count > 1 ? kv[1] : [] }
  }
  return nil
}

/// Current UTC time as YYYY-MM-DDTHH:MM:SS.sssZ via wasi-libc timespec_get/gmtime_r/strftime.
func nowISO8601() -> String {
  var ts = timespec()
  timespec_get(&ts, TIME_UTC)  // C11, backed by WASI clock_time_get
  var t = ts.tv_sec
  var tm = tm()
  gmtime_r(&t, &tm)
  var buf = [CChar](repeating: 0, count: 32)
  let n = strftime(&buf, buf.count, "%Y-%m-%dT%H:%M:%S", &tm)
  let ms = Int(ts.tv_nsec) / 1_000_000
  let msStr = ms < 10 ? "00\(ms)" : ms < 100 ? "0\(ms)" : "\(ms)"
  let head = String(decoding: buf[..<n].map { UInt8(bitPattern: $0) }, as: UTF8.self)
  return "\(head).\(msStr)Z"
}
