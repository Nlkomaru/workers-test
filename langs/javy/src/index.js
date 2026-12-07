import mod from "./main.wasm";
import { makeWasi, toResponse } from "./wasi.js";

export default {
  async fetch(request) {
    const wasi = makeWasi(new TextEncoder().encode(`${request.method} ${request.url}`));
    const instance = await WebAssembly.instantiate(mod, wasi.imports);
    wasi.setMemory(instance.exports.memory);
    return toResponse(wasi.run(instance.exports._start));
  },
};
