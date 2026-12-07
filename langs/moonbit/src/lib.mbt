// Request handling for the MoonBit worker (see SPEC.md).
// Routing, query parsing, JSON, RNG and time formatting all run here;
// the JS glue only passes method + URL in and status + content type + body out.

///|
/// Host entropy: one random 32-bit word from `crypto.getRandomValues`.
fn host_random_u32() -> Int32 = "host" "random_u32"

///|
struct Response {
  status : Int32
  content_type : String
  body : String
}

///|
let json_type = "application/json"

///|
fn json_response(status : Int32, json : Json) -> Response {
  { status, content_type: json_type, body: json.stringify(), }
}

///|
fn not_found() -> Response {
  { status: 404, content_type: "text/plain; charset=utf-8", body: "Not Found", }
}

///|
/// Splits an absolute URL into (path, query). The fragment is dropped.
fn split_url(url : String) -> (StringView, StringView) {
  let mut rest = url[:]
  match rest.find("#") {
    Some(i) => rest = rest[:i]
    None => ()
  }
  match rest.find("://") {
    Some(i) => {
      let after = rest[i + 3:]
      rest = match after.find("/") {
        Some(j) => after[j:]
        None => "/"
      }
    }
    None => ()
  }
  match rest.find("?") {
    Some(i) => (rest[:i], rest[i + 1:])
    None => (rest, "")
  }
}

///|
/// Value of the first `key` parameter in a query string, if present.
fn query_param(query : StringView, key : String) -> StringView? {
  for pair in query.split("&") {
    match pair.find("=") {
      Some(i) => if pair[:i] == key { return Some(pair[i + 1:]) }
      None => if pair == key { return Some("") }
    }
  }
  None
}

///|
/// Parses `sides`: a decimal integer in 1..=1000000.
fn parse_sides(s : StringView) -> Int32? {
  if s.length() == 0 || s.length() > 7 {
    return None
  }
  for c in s {
    if c < '0' || c > '9' {
      return None
    }
  }
  let n = @string.parse_int(s) catch { _ => return None }
  if n >= 1 && n <= 1000000 {
    Some(n)
  } else {
    None
  }
}

///|
fn seeded_rand() -> @random.Rand {
  let seed = FixedArray::make(32, b'\x00')
  for i in 0..<8 {
    let w = host_random_u32()
    for k in 0..<4 {
      seed[i * 4 + k] = ((w >> (k * 8)) & 0xff).to_byte()
    }
  }
  @random.Rand::chacha8(seed=Bytes::from_array(seed))
}

///|
fn dice(query : StringView) -> Response {
  let sides = match query_param(query, "sides") {
    None => Some(6)
    Some(s) => parse_sides(s)
  }
  match sides {
    None =>
      json_response(400, {
        "error": "sides must be an integer between 1 and 1000000",
      })
    Some(n) => {
      let value = seeded_rand().int(limit=n) + 1
      json_response(200, {
        "sides": Json::number(n.to_double()),
        "value": Json::number(value.to_double()),
      })
    }
  }
}

///|
fn pad(n : Int64, width : Int32) -> String {
  n.to_string().pad_start(width, '0')
}

///|
/// Formats epoch milliseconds as `YYYY-MM-DDTHH:MM:SS.sssZ` (UTC).
/// Core has no calendar library, so this uses Hinnant's civil-from-days.
fn format_utc(ms : Int64) -> String {
  let days = if ms >= 0L {
    ms / 86400000L
  } else {
    (ms - 86399999L) / 86400000L
  }
  let ms_of_day = ms - days * 86400000L
  let z = days + 719468L
  let era = (if z >= 0L { z } else { z - 146096L }) / 146097L
  let doe = z - era * 146097L
  let yoe = (doe - doe / 1460L + doe / 36524L - doe / 146096L) / 365L
  let doy = doe - (365L * yoe + yoe / 4L - yoe / 100L)
  let mp = (5L * doy + 2L) / 153L
  let d = doy - (153L * mp + 2L) / 5L + 1L
  let m = if mp < 10L { mp + 3L } else { mp - 9L }
  let y = yoe + era * 400L + (if m <= 2L { 1L } else { 0L })
  let h = ms_of_day / 3600000L
  let mi = ms_of_day / 60000L % 60L
  let s = ms_of_day / 1000L % 60L
  let sss = ms_of_day % 1000L
  "\{pad(y, 4)}-\{pad(m, 2)}-\{pad(d, 2)}T\{pad(h, 2)}:\{pad(mi, 2)}:\{pad(s, 2)}.\{pad(sss, 3)}Z"
}

///|
fn route(meth : String, url : String) -> Response {
  if meth != "GET" {
    return not_found()
  }
  let (path, query) = split_url(url)
  match path {
    "/hello" => json_response(200, { "message": "hello world" })
    "/dice" => dice(query)
    "/time" =>
      {
        status: 200,
        content_type: "text/plain; charset=utf-8",
        body: format_utc(@env.now().reinterpret_as_int64()),
      }
    _ => not_found()
  }
}

// ---- exports for the JS glue ----

///|
#export_name("input_new")
pub fn input_new() -> StringBuilder {
  StringBuilder()
}

///|
#export_name("input_push")
pub fn input_push(sb : StringBuilder, code_unit : Int32) -> Unit {
  sb.write_char(code_unit.unsafe_to_char())
}

///|
#export_name("handle")
pub fn handle(meth : StringBuilder, url : StringBuilder) -> Response {
  route(meth.to_string(), url.to_string())
}

///|
#export_name("resp_status")
pub fn resp_status(r : Response) -> Int32 {
  r.status
}

///|
#export_name("resp_content_type")
pub fn resp_content_type(r : Response) -> String {
  r.content_type
}

///|
#export_name("resp_body")
pub fn resp_body(r : Response) -> String {
  r.body
}

///|
#export_name("str_len")
pub fn str_len(s : String) -> Int32 {
  s.length()
}

///|
#export_name("str_code_unit")
pub fn str_code_unit(s : String, i : Int32) -> Int32 {
  s.code_unit_at(i).to_int()
}
