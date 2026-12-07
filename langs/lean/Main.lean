/-
The worker, in the style of Lasm's `fetch` template: a handler on the web's own
`Request` and `Response` (Lasm.JS.Web), published with `Lasm.JS.exportDefault`.
  GET /hello          {"message":"hello world"}
  GET /dice?sides=N   {"sides":N,"value":V}   (400 {"error":…} if N is invalid)
  GET /time           2026-12-07T12:34:56.789Z (text/plain)
  anything else       404
-/
import Lasm.JS
import Lasm.JS.Web.Fetch
import Lasm.JS.Web.Url
import Lean.Data.Json
import Std.Time
open Lasm.JS Lasm.JS.Web Lean

namespace Handler

def reply (status : Nat) (contentType : String) (body : String) : IO Response :=
  Response.new (some (.bufferSource body.toUTF8))
    (some { status := some status, headers := some (.record ⟨#[("content-type", contentType)]⟩) })

def json (status : Nat) (body : Json) : IO Response :=
  reply status "application/json" body.compress

/-- `sides` must be a decimal integer in `1..=1000000`; absent means 6. -/
def parseSides : Option String → Option Nat
  | none => some 6
  | some s =>
    if s.isEmpty || s.length > 7 || !s.all Char.isDigit then none
    else let n := s.toNat!; if 1 ≤ n && n ≤ 1000000 then some n else none

/-- `IO.stdGenRef` is seeded during module initialization, at global scope, where Workers
give no entropy; reseed it from the host (`crypto.getRandomValues`) on the first request. -/
initialize seeded : IO.Ref Bool ← IO.mkRef false

def dice (sides? : Option String) : IO Response := do
  match parseSides sides? with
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
  let url ← URL.new (← request.url)
  match ← request.method, ← url.pathname with
  | "GET", "/hello" => json 200 (Json.mkObj [("message", "hello world")])
  | "GET", "/dice" => dice (← (← url.searchParams).get "sides")
  | "GET", "/time" => time
  | _, _ => reply 404 "text/plain; charset=utf-8" "Not Found\n"

end Handler

def main : IO Unit := exportDefault Handler.handle
