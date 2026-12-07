import mod from "./hello.wasm";
import { instantiate } from "./hello.js";

// Instantiate lazily inside the first request: Workers forbid entropy/timers at global scope.
let wasm;

export default {
  async fetch(request) {
    wasm ??= await instantiate(mod);
    const { status, contentType, body } = wasm.handle(request.method, request.url);
    return new Response(body, { status, headers: { "content-type": contentType } });
  },
};
