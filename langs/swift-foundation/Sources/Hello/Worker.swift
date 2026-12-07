// Swift (full stdlib, not Embedded) + FoundationEssentials worker.
// The JS glue writes "<METHOD> <URL>" into linear memory, calls `handle`, then
// reads status / content type / body back.
import FoundationEssentials

nonisolated(unsafe) var inBuf: [UInt8] = []
nonisolated(unsafe) var outBody: [UInt8] = []
nonisolated(unsafe) var outType: [UInt8] = []

@_expose(wasm, "alloc") @_cdecl("alloc")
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

@_expose(wasm, "handle") @_cdecl("handle")
func handle() -> Int32 {
  let (status, type, body) = route(String(decoding: inBuf, as: UTF8.self))
  outType = Array(type.utf8)
  outBody = Array(body)
  return Int32(status)
}

struct Hello: Encodable { let message: String }
struct Dice: Encodable { let sides: Int; let value: Int }
struct Failure: Encodable { let error: String }

let json = "application/json"

func encode(_ value: some Encodable) -> Data {
  let encoder = JSONEncoder()
  encoder.outputFormatting = .sortedKeys
  return try! encoder.encode(value)
}

func route(_ req: String) -> (Int, String, Data) {
  let parts = req.split(separator: " ", maxSplits: 1)
  guard parts.count == 2, let url = URLComponents(string: String(parts[1])) else {
    return (400, "text/plain", Data("bad request".utf8))
  }
  guard parts[0] == "GET" else { return (405, "text/plain", Data("method not allowed".utf8)) }
  switch url.path {
  case "/hello":
    return (200, json, encode(Hello(message: "hello world")))
  case "/dice":
    var sides = 6
    if let raw = url.queryItems?.first(where: { $0.name == "sides" }) {
      guard let n = Int(raw.value ?? ""), (1...1_000_000).contains(n) else {
        return (400, json, encode(Failure(error: "sides must be an integer in 1..=1000000")))
      }
      sides = n
    }
    // SystemRandomNumberGenerator -> WASI random_get
    return (200, json, encode(Dice(sides: sides, value: Int.random(in: 1...sides))))
  case "/time":
    let style = Date.ISO8601FormatStyle(includingFractionalSeconds: true, timeZone: .gmt)
    return (200, "text/plain; charset=utf-8", Data(Date().formatted(style).utf8))
  default:
    return (404, "text/plain", Data("not found".utf8))
  }
}
