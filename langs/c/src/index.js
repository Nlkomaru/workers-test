import mod from "./hello.wasm";

// WASI stubs for the imports wasi-libc links in. Entropy and the clock come from the host.
const ENOSYS = 52;
let ex;
const wasi_snapshot_preview1 = {
  fd_close: () => ENOSYS,
  fd_write: () => ENOSYS,
  random_get: (ptr, len) => {
    crypto.getRandomValues(new Uint8Array(ex.memory.buffer, ptr, len));
    return 0;
  },
  clock_time_get: (_id, _precision, ptr) => {
    new DataView(ex.memory.buffer).setBigUint64(ptr, BigInt(Date.now()) * 1000000n, true);
    return 0;
  },
};

const enc = new TextEncoder();
const dec = new TextDecoder();

export default {
  fetch(request) {
    // Instantiate lazily: Workers forbid random values at global scope.
    if (!ex) {
      ex = new WebAssembly.Instance(mod, { wasi_snapshot_preview1 }).exports;
      ex._initialize();
    }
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
