// Verify a running worker against the shared endpoint spec (see SPEC.md).
// Usage: bun scripts/check-spec.mjs <base-url>
const base = (process.argv[2] ?? "").replace(/\/$/, "");
if (!base) {
  console.error("usage: bun scripts/check-spec.mjs <base-url>");
  process.exit(1);
}

const failures = [];
const expect = (ok, msg) => {
  if (!ok) failures.push(msg);
};

async function get(path) {
  const res = await fetch(base + path);
  const text = await res.text();
  return { status: res.status, ctype: res.headers.get("content-type") ?? "", text };
}
const json = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

// /hello
{
  const r = await get("/hello");
  expect(r.status === 200, `/hello status ${r.status}`);
  expect(r.ctype.startsWith("application/json"), `/hello content-type "${r.ctype}"`);
  expect(JSON.stringify(json(r.text)) === JSON.stringify({ message: "hello world" }), `/hello body ${r.text}`);
}

// /dice and /dice?sides=N
async function dice(query, sides) {
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    const r = await get(`/dice${query}`);
    const body = json(r.text);
    const ok =
      r.status === 200 &&
      r.ctype.startsWith("application/json") &&
      body &&
      Object.keys(body).sort().join() === "sides,value" &&
      body.sides === sides &&
      Number.isInteger(body.value) &&
      body.value >= 1 &&
      body.value <= sides;
    if (!ok) {
      failures.push(`/dice${query} -> ${r.status} ${r.ctype} ${r.text}`);
      return;
    }
    seen.add(body.value);
  }
  expect(sides === 1 || seen.size > 1, `/dice${query} always returned ${[...seen]}`);
}
await dice("", 6);
await dice("?sides=20", 20);
await dice("?sides=1", 1);
await dice("?sides=1000000", 1000000);

for (const bad of ["abc", "0", "-1", "1.5", "1000001", ""]) {
  const r = await get(`/dice?sides=${bad}`);
  const body = json(r.text);
  expect(
    r.status === 400 && r.ctype.startsWith("application/json") && typeof body?.error === "string",
    `/dice?sides=${bad} -> ${r.status} ${r.ctype} ${r.text}`,
  );
}

// /time
{
  const before = Date.now();
  const r = await get("/time");
  const after = Date.now();
  expect(r.status === 200, `/time status ${r.status}`);
  expect(r.ctype.startsWith("text/plain"), `/time content-type "${r.ctype}"`);
  const okFormat = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(r.text);
  expect(okFormat, `/time body "${r.text}"`);
  if (okFormat) {
    const t = Date.parse(r.text);
    expect(t >= before - 5000 && t <= after + 5000, `/time ${r.text} is not close to now`);
  }
}

// unknown path
{
  const r = await get("/nope");
  expect(r.status === 404, `/nope status ${r.status}`);
}

if (failures.length) {
  console.error("CHECK FAILED");
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log("CHECK OK");
