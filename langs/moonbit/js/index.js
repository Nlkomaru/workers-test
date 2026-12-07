// Worker entry: bridges the request to the MoonBit wasm-gc module.
// The JSON body is built inside wasm; this glue only copies the resulting
// MoonBit String (an opaque GC reference) out as UTF-16 code units.
import mod from "./hello.wasm";

const { body, str_len, str_code_unit } = new WebAssembly.Instance(mod, {}).exports;

function toJsString(s) {
  const n = str_len(s);
  const units = new Array(n);
  for (let i = 0; i < n; i++) units[i] = str_code_unit(s, i);
  return String.fromCharCode(...units);
}

export default {
  fetch() {
    return new Response(toJsString(body()), {
      headers: { "content-type": "application/json" },
    });
  },
};
