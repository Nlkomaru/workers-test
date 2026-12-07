import plugin from "./plugin.wasm";
import mod from "./main.wasm";
import { makeWasi, toResponse } from "./wasi.js";

export default {
  async fetch(request) {
    const wasi = makeWasi(new TextEncoder().encode(`${request.method} ${request.url}`));
    const p = await WebAssembly.instantiate(plugin, wasi.imports);
    wasi.setMemory(p.exports.memory);
    const instance = await WebAssembly.instantiate(mod, { "javy-default-plugin-v4": p.exports });
    return toResponse(wasi.run(instance.exports._start));
  },
};
