import mod from "./hello.wasm";

// Minimal WASI stubs for the imports wasi-libc links in.
const ENOSYS = 52;
let exports;
const wasi_snapshot_preview1 = {
  fd_close: () => ENOSYS,
  fd_write: () => ENOSYS,
  random_get: (ptr, len) => {
    crypto.getRandomValues(new Uint8Array(exports.memory.buffer, ptr, len));
    return 0;
  },
};

// Instantiate lazily: _initialize calls random_get, which Workers forbid in global scope.
function init() {
  exports = new WebAssembly.Instance(mod, { wasi_snapshot_preview1 }).exports;
  exports._initialize();
}

export default {
  fetch() {
    if (!exports) init();
    const ptr = exports.body_ptr();
    const body = new Uint8Array(exports.memory.buffer, ptr, exports.body_len()).slice();
    return new Response(body, { headers: { "content-type": "application/json" } });
  },
};
