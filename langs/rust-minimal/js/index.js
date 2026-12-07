import wasm from "./hello.wasm";

const instance = new WebAssembly.Instance(wasm, {});
const { memory, handle, body_len } = instance.exports;

export default {
  fetch() {
    const ptr = handle();
    const body = new Uint8Array(memory.buffer, ptr, body_len()).slice();
    return new Response(body, { headers: { "content-type": "application/json" } });
  },
};
