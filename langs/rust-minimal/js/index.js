import wasm from "./hello.wasm";

const imports = {
  env: {
    random_u32: () => crypto.getRandomValues(new Uint32Array(1))[0],
    now_ms: () => Date.now(),
  },
};

export default {
  fetch(request) {
    // A fresh instance per request: the bump allocator never frees.
    const { memory, alloc, handle } = new WebAssembly.Instance(wasm, imports).exports;
    const url = new URL(request.url);
    const input = new TextEncoder().encode(url.pathname + url.search);
    const ptr = alloc(input.length);
    new Uint8Array(memory.buffer, ptr, input.length).set(input);
    const [status, ctypePtr, ctypeLen, bodyPtr, bodyLen] = new Uint32Array(memory.buffer, handle(ptr, input.length), 5);
    const bytes = (p, n) => new Uint8Array(memory.buffer, p, n).slice();
    return new Response(bytes(bodyPtr, bodyLen), {
      status,
      headers: { "content-type": new TextDecoder().decode(bytes(ctypePtr, ctypeLen)) },
    });
  },
};
