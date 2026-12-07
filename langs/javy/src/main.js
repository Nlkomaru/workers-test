// Runs inside QuickJS (Javy). Reads "METHOD URL" from stdin and writes
// "STATUS\nCONTENT-TYPE\nBODY" to stdout.
function readStdin() {
  const chunks = [];
  let total = 0;
  for (;;) {
    const buf = new Uint8Array(1024);
    const n = Javy.IO.readSync(0, buf);
    if (n === 0) break;
    chunks.push(buf.subarray(0, n));
    total += n;
  }
  const all = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    all.set(c, off);
    off += c.length;
  }
  return new TextDecoder().decode(all);
}

// Javy has no URL/URLSearchParams global, so split the URL by hand.
function parseUrl(url) {
  const rest = url.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i, "").split("#")[0];
  const q = rest.indexOf("?");
  const path = q < 0 ? rest : rest.slice(0, q);
  const query = new Map();
  if (q >= 0) {
    for (const pair of rest.slice(q + 1).split("&")) {
      if (pair === "") continue;
      const eq = pair.indexOf("=");
      const k = eq < 0 ? pair : pair.slice(0, eq);
      const v = eq < 0 ? "" : pair.slice(eq + 1);
      const key = decodeURIComponent(k.replace(/\+/g, " "));
      if (!query.has(key)) query.set(key, decodeURIComponent(v.replace(/\+/g, " ")));
    }
  }
  return { path: path || "/", query };
}

function json(status, value) {
  return [status, "application/json", JSON.stringify(value)];
}

function handle(method, url) {
  const { path, query } = parseUrl(url);
  if (method !== "GET") return [404, "text/plain; charset=utf-8", "not found"];
  switch (path) {
    case "/hello":
      return json(200, { message: "hello world" });
    case "/dice": {
      let sides = 6;
      if (query.has("sides")) {
        const s = query.get("sides");
        if (!/^\d+$/.test(s) || +s < 1 || +s > 1000000) {
          return json(400, { error: "sides must be an integer in 1..=1000000" });
        }
        sides = +s;
      }
      return json(200, { sides, value: 1 + Math.floor(Math.random() * sides) });
    }
    case "/time":
      return [200, "text/plain; charset=utf-8", new Date().toISOString()];
    default:
      return [404, "text/plain; charset=utf-8", "not found"];
  }
}

const input = readStdin();
const sp = input.indexOf(" ");
const [status, ctype, body] = handle(input.slice(0, sp), input.slice(sp + 1));
Javy.IO.writeSync(1, new TextEncoder().encode(`${status}\n${ctype}\n${body}`));
