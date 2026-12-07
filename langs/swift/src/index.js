// Hand-written glue for the Embedded Swift reactor module. Only the WASI calls
// the module imports are provided; randomness and the clock come from the host.
import mod from "./hello.wasm";

let inst;
const mem = () => new Uint8Array(inst.exports.memory.buffer);
const wasi = {
  random_get(ptr, len) {
    crypto.getRandomValues(mem().subarray(ptr, ptr + len));
    return 0;
  },
  clock_time_get(_id, _precision, out) {
    new DataView(inst.exports.memory.buffer).setBigUint64(out, BigInt(Date.now()) * 1_000_000n, true);
    return 0;
  },
  fd_write: () => 52, // ENOSYS: stdout/stderr are only used for fatal-error messages
  fd_seek: () => 52,
  fd_close: () => 52,
};

function instance() {
  if (!inst) {
    inst = new WebAssembly.Instance(mod, { wasi_snapshot_preview1: wasi });
    inst.exports._initialize();
  }
  return inst;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

export default {
  async fetch(request) {
    const { exports: x } = instance();
    const req = enc.encode(`${request.method} ${request.url}`);
    const ptr = x.alloc(req.length);
    mem().set(req, ptr);
    const status = x.handle();
    const m = mem();
    const type = dec.decode(m.subarray(x.type_ptr(), x.type_ptr() + x.type_len()));
    const body = dec.decode(m.subarray(x.body_ptr(), x.body_ptr() + x.body_len()));
    return new Response(body, { status, headers: { "content-type": type } });
  },
};
