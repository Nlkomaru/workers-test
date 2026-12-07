import mod from "./hello.wasm";

const env = {
  random_u32: () => crypto.getRandomValues(new Uint32Array(1))[0],
  now_ms: () => Date.now(),
};
const enc = new TextEncoder();
const dec = new TextDecoder();
let ex;

export default {
  fetch(request) {
    // Instantiate lazily, inside the request.
    ex ??= new WebAssembly.Instance(mod, { env }).exports;
    const url = enc.encode(request.url);
    const cap = ex.req_cap();
    if (url.length <= cap) new Uint8Array(ex.memory.buffer, ex.req_buf(), cap).set(url);
    const status = ex.handle(url.length, request.method === "GET" ? 1 : 0);
    const mem = ex.memory.buffer;
    const body = new Uint8Array(mem, ex.resp_ptr(), ex.resp_len()).slice();
    const ctype = dec.decode(new Uint8Array(mem, ex.ctype_ptr(), ex.ctype_len()));
    return new Response(body, { status, headers: { "content-type": ctype } });
  },
};
