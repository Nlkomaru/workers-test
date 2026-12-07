// Routing, query parsing, RNG and time formatting run here, inside wasm.
// AssemblyScript has no standard URL parser or JSON library, so the URL is split
// with String ops (query values decoded with std decodeURIComponent) and JSON is
// built by hand.

class Res {
  status: i32 = 200;
  contentType: string = "application/json";
  body: string = "";
}

function res(status: i32, contentType: string, body: string): Res {
  const r = new Res();
  r.status = status;
  r.contentType = contentType;
  r.body = body;
  return r;
}

function jsonError(message: string): Res {
  return res(400, "application/json", '{"error":"' + message + '"}');
}

// Returns the value of `key` in a query string (without "?"), or null if absent.
function queryParam(query: string, key: string): string | null {
  const pairs = query.split("&");
  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i];
    const eq = pair.indexOf("=");
    const k = eq < 0 ? pair : pair.substring(0, eq);
    if (decodeURIComponent(k.replaceAll("+", " ")) == key) {
      return eq < 0 ? "" : decodeURIComponent(pair.substring(eq + 1).replaceAll("+", " "));
    }
  }
  return null;
}

function dice(query: string): Res {
  let sides = 6;
  const raw = queryParam(query, "sides");
  if (raw !== null) {
    const s = raw;
    if (s.length == 0 || s.length > 7) return jsonError("sides must be an integer in 1..=1000000");
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c < 48 || c > 57) return jsonError("sides must be an integer in 1..=1000000");
    }
    sides = I32.parseInt(s, 10);
    if (sides < 1 || sides > 1000000) return jsonError("sides must be an integer in 1..=1000000");
  }
  // Math.random is seeded lazily on first use via the host `env.seed` import.
  const value = <i32>Math.floor(Math.random() * <f64>sides) + 1;
  return res(200, "application/json", '{"sides":' + sides.toString() + ',"value":' + value.toString() + "}");
}

export function handle(method: string, url: string): Res {
  // Strip scheme and authority: "https://host/path?query#frag" -> "/path?query".
  let rest = url;
  const scheme = rest.indexOf("://");
  if (scheme >= 0) {
    const slash = rest.indexOf("/", scheme + 3);
    rest = slash < 0 ? "/" : rest.substring(slash);
  }
  const hash = rest.indexOf("#");
  if (hash >= 0) rest = rest.substring(0, hash);
  const q = rest.indexOf("?");
  const path = q < 0 ? rest : rest.substring(0, q);
  const query = q < 0 ? "" : rest.substring(q + 1);

  if (method != "GET") return res(404, "text/plain; charset=utf-8", "not found");
  if (path == "/hello") return res(200, "application/json", '{"message":"hello world"}');
  if (path == "/dice") return dice(query);
  if (path == "/time") return res(200, "text/plain; charset=utf-8", new Date(Date.now()).toISOString());
  return res(404, "text/plain; charset=utf-8", "not found");
}
