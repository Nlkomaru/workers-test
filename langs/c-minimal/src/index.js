import mod from "./hello.wasm";

const { exports } = new WebAssembly.Instance(mod, {});

export default {
  fetch() {
    const ptr = exports.body_ptr();
    const body = new Uint8Array(exports.memory.buffer, ptr, exports.body_len()).slice();
    return new Response(body, { headers: { "content-type": "application/json" } });
  },
};
