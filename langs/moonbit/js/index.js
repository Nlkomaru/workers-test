// Worker entry: bridges the request to the MoonBit wasm-gc module.
// Routing, parsing, JSON, RNG and time formatting run inside wasm; this glue
// copies method/URL in and status/content-type/body out as UTF-16 code units
// (MoonBit strings are opaque GC references without js-string builtins).
import mod from "./hello.wasm";

const imports = {
  host: { random_u32: () => crypto.getRandomValues(new Uint32Array(1))[0] | 0 },
  __moonbit_time_unstable: { now: () => BigInt(Date.now()) },
};

let wasm; // instantiated lazily, inside a request

function toWasm(s) {
  const sb = wasm.input_new();
  for (let i = 0; i < s.length; i++) wasm.input_push(sb, s.charCodeAt(i));
  return sb;
}

function toJs(s) {
  const n = wasm.str_len(s);
  const units = new Array(n);
  for (let i = 0; i < n; i++) units[i] = wasm.str_code_unit(s, i);
  return String.fromCharCode(...units);
}

export default {
  fetch(request) {
    wasm ??= new WebAssembly.Instance(mod, imports).exports;
    const r = wasm.handle(toWasm(request.method), toWasm(request.url));
    return new Response(toJs(wasm.resp_body(r)), {
      status: wasm.resp_status(r),
      headers: { "content-type": toJs(wasm.resp_content_type(r)) },
    });
  },
};
