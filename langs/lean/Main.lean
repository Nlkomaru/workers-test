import Lasm.JS
import Lasm.JS.Web.Fetch
import Lean.Data.Json
import Std.Time
open Lasm.JS Lasm.JS.Web Lean

/-! The endpoints of SPEC.md. Routing and query parsing are plain Lean string code,
JSON is `Lean.Json`, random numbers are `IO.rand` (Lean's `StdGen`), the clock is
`Std.Time`. Only the request URL comes from JavaScript. -/

/-- Decodes `%XX` escapes and `+`; text that is not valid UTF-8 afterwards is kept as it was. -/
def percentDecode (s : String) : String := Id.run do
  let hex (b : UInt8) : Option UInt8 :=
    if 48 ≤ b && b ≤ 57 then some (b - 48) else if 65 ≤ b && b ≤ 70 then some (b - 55)
    else if 97 ≤ b && b ≤ 102 then some (b - 87) else none
  let bytes := s.toUTF8
  let mut out := ByteArray.empty
  let mut i := 0
  while i < bytes.size do
    if bytes[i]! == 37 && i + 2 < bytes.size then
      if let (some h, some l) := (hex bytes[i + 1]!, hex bytes[i + 2]!) then
        out := out.push (h * 16 + l); i := i + 3; continue
    out := out.push (if bytes[i]! == 43 then 32 else bytes[i]!)
    i := i + 1
  return (String.fromUTF8? out).getD s

/-- Splits an absolute URL into its path and its decoded query parameters. -/
def splitUrl (url : String) : String × List (String × String) :=
  let afterScheme := match url.splitOn "://" with
    | _ :: rest@(_ :: _) => "://".intercalate rest
    | _ => url
  let pathAndQuery := match afterScheme.splitOn "/" with
    | _ :: rest => "/" ++ "/".intercalate rest
    | [] => "/"
  let noFragment := (pathAndQuery.splitOn "#").headD ""
  match noFragment.splitOn "?" with
  | path :: rest =>
    let query := "?".intercalate rest
    let params := (query.splitOn "&").filter (· ≠ "") |>.map fun kv =>
      match kv.splitOn "=" with
      | k :: v => (percentDecode k, percentDecode ("=".intercalate v))
      | [] => ("", "")
    (path, params)
  | [] => ("/", [])

def reply (status : Nat) (contentType : String) (body : String) : IO Response :=
  Response.new (some (.bufferSource body.toUTF8))
    (some { status := some status, headers := some (.record ⟨#[("content-type", contentType)]⟩) })

def json (status : Nat) (body : Json) : IO Response :=
  reply status "application/json" body.compress

/-- `IO.stdGenRef` is seeded while the module initializes, at global scope, where Workers
give no entropy; reseed it from the host (`crypto.getRandomValues`) on the first request. -/
initialize seeded : IO.Ref Bool ← IO.mkRef false

def dice (params : List (String × String)) : IO Response := do
  let sides? : Option Nat := match params.lookup "sides" with
    | none => some 6
    | some s => if s.length ≤ 7 && !s.isEmpty && s.all Char.isDigit then
        let n := s.toNat!; if 1 ≤ n && n ≤ 1000000 then some n else none
      else none
  match sides? with
  | none => json 400 (Json.mkObj [("error", "sides must be an integer in 1..=1000000")])
  | some sides =>
    unless (← seeded.get) do
      IO.setRandSeed (← IO.getRandomBytes 8).toUInt64LE!.toNat
      seeded.set true
    let value ← IO.rand 1 sides
    json 200 (Json.mkObj [("sides", sides), ("value", value)])

def time : IO Response := do
  let now ← Std.Time.Timestamp.now
  let utc := Std.Time.PlainDateTime.ofWallTime (.ofTimestamp now Std.Time.TimeZone.Offset.zero)
  reply 200 "text/plain; charset=utf-8" (utc.format "uuuu-MM-dd'T'HH:mm:ss.SSS'Z'")

def handle (request : Request) : Async Response := do
  let (path, params) := splitUrl (← request.url)
  match ← request.method, path with
  | "GET", "/hello" => json 200 (Json.mkObj [("message", "hello world")])
  | "GET", "/dice" => dice params
  | "GET", "/time" => time
  | _, _ => reply 404 "text/plain; charset=utf-8" "Not Found"

def main : IO Unit := exportDefault handle
