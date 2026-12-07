// Minimal glue: a WASI preview1 stub surface plus one call into the C# `hello` export.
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

export default {
  fetch() {
    if (!instance) {
      instance = new WebAssembly.Instance(wasmModule, imports);
      instance.exports._initialize();
    }
    const { hello, hello_free, memory } = instance.exports;
    const packed = hello(); // i64 -> BigInt: (len << 32) | ptr
    const ptr = Number(packed & 0xffffffffn);
    const len = Number(packed >> 32n);
    const body = new Uint8Array(memory.buffer, ptr, len).slice();
    hello_free(ptr);
    return new Response(body, { headers: { "content-type": "application/json" } });
  },
};
