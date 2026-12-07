// Minimal glue: a WASI preview1 stub surface; passes "METHOD URL" in and status, content type and body out.
import wasmModule from "./app.wasm";

let instance;
const mem = () => new DataView(instance.exports.memory.buffer);
const wasi = {
  clock_time_get: (_id, _precision, out) => {
    mem().setBigUint64(out, BigInt(Date.now()) * 1000000n, true);
    return 0;
  },
  random_get: (ptr, len) => {
    crypto.getRandomValues(new Uint8Array(instance.exports.memory.buffer, ptr, len));
    return 0;
  },
  environ_sizes_get: (count, size) => {
    mem().setUint32(count, 0, true);
    mem().setUint32(size, 0, true);
    return 0;
  },
  environ_get: () => 0,
  proc_exit: (code) => {
    throw new Error(`proc_exit(${code})`);
  },
};
const imports = {};
for (const { module, name } of WebAssembly.Module.imports(wasmModule)) {
  (imports[module] ??= {})[name] = wasi[name] ?? (() => 52); // ENOSYS
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export default {
  fetch(request) {
    if (!instance) {
      instance = new WebAssembly.Instance(wasmModule, imports);
      instance.exports._initialize();
    }
    const { alloc, dealloc, handle, memory } = instance.exports;
    const input = encoder.encode(`${request.method} ${request.url}`);
    const inPtr = alloc(input.length);
    new Uint8Array(memory.buffer, inPtr, input.length).set(input);
    const packed = handle(inPtr, input.length); // i64 -> BigInt: (len << 32) | ptr
    dealloc(inPtr);
    const ptr = Number(packed & 0xffffffffn);
    const len = Number(packed >> 32n);
    const out = new Uint8Array(memory.buffer, ptr, len).slice();
    dealloc(ptr);
    // "STATUS\nCONTENT-TYPE\nBODY"
    const nl1 = out.indexOf(10);
    const nl2 = out.indexOf(10, nl1 + 1);
    return new Response(out.subarray(nl2 + 1), {
      status: Number(decoder.decode(out.subarray(0, nl1))),
      headers: { "content-type": decoder.decode(out.subarray(nl1 + 1, nl2)) },
    });
  },
};
