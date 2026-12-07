(* Routing (Uri), JSON (Yojson), RNG (Stdlib.Random) and time formatting
   (Unix.gmtime + Printf) all run inside wasm. The JS glue only passes the
   method and URL in and gets [status; content-type; body] back. *)
open Js_of_ocaml

let json = "application/json"

let rng = lazy (Random.State.make_self_init ())

let dice uri =
  let invalid () =
    (400, json, `Assoc [ ("error", `String "sides must be an integer in 1..=1000000") ])
  in
  let sides =
    match Uri.get_query_param uri "sides" with
    | None -> Some 6
    | Some s ->
        if s <> "" && String.for_all (fun c -> c >= '0' && c <= '9') s && String.length s <= 7
        then
          let n = int_of_string s in
          if n >= 1 && n <= 1_000_000 then Some n else None
        else None
  in
  match sides with
  | None -> invalid ()
  | Some n ->
      let v = 1 + Random.State.int (Lazy.force rng) n in
      (200, json, `Assoc [ ("sides", `Int n); ("value", `Int v) ])

let time () =
  let t = Unix.gettimeofday () in
  let tm = Unix.gmtime t in
  let ms = int_of_float (Float.rem (t *. 1000.) 1000.) in
  Printf.sprintf "%04d-%02d-%02dT%02d:%02d:%02d.%03dZ" (tm.tm_year + 1900) (tm.tm_mon + 1)
    tm.tm_mday tm.tm_hour tm.tm_min tm.tm_sec ms

let handle meth url =
  let uri = Uri.of_string url in
  if meth <> "GET" then (404, "text/plain", "not found")
  else
    match Uri.path uri with
    | "/hello" ->
        (200, json, Yojson.Safe.to_string (`Assoc [ ("message", `String "hello world") ]))
    | "/dice" ->
        let status, ct, j = dice uri in
        (status, ct, Yojson.Safe.to_string j)
    | "/time" -> (200, "text/plain; charset=utf-8", time ())
    | _ -> (404, "text/plain", "not found")

let () =
  Js.Unsafe.set Js.Unsafe.global "__ocamlHandle"
    (Js.wrap_callback (fun meth url ->
         let status, ct, body = handle (Js.to_string meth) (Js.to_string url) in
         Js.array [| Js.Unsafe.inject status; Js.Unsafe.inject (Js.string ct);
                     Js.Unsafe.inject (Js.string body) |]))
