import mod from "./hello.wasm";

const { exports } = new WebAssembly.Instance(mod, {});
const decoder = new TextDecoder();

export default {
  fetch() {
    const len = exports.respond();
    const body = decoder.decode(new Uint8Array(exports.memory.buffer, exports.body_ptr(), len));
    return new Response(body, { headers: { "content-type": "application/json" } });
  },
};
