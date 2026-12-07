import mod from "./hello.wasm";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
let exports;
const bytes = (ptr, len) => new Uint8Array(exports.memory.buffer, ptr, len);

// Instantiate lazily: randomness and timers are not allowed at global scope.
function instance() {
  exports ??= new WebAssembly.Instance(mod, {
    env: {
      random_get: (ptr, len) => crypto.getRandomValues(bytes(ptr, len)),
      now_ms: () => Date.now(),
    },
  }).exports;
  return exports;
}

export default {
  fetch(request) {
    const x = instance();
    const req = encoder.encode(`${request.method} ${request.url}`);
    bytes(x.input_ptr(), x.input_cap()).set(req.subarray(0, x.input_cap()));
    const status = x.handle(req.length);
    const body = decoder.decode(bytes(x.body_ptr(), x.body_len()));
    const type = decoder.decode(bytes(x.ctype_ptr(), x.ctype_len()));
    return new Response(body, { status, headers: { "content-type": type } });
  },
};
