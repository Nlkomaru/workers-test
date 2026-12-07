// Hand-written glue for the Swift + FoundationEssentials reactor module.
// Minimal WASI: real random_get / clock_time_get backed by the host, empty
// args/env, no preopened dirs, every other import returns ENOSYS.
import mod from "./hello.wasm";

const ENOSYS = 52;
const EBADF = 8;
let inst;
const view = () => new DataView(inst.exports.memory.buffer);
const mem = () => new Uint8Array(inst.exports.memory.buffer);
const zero2 = (a, b) => (view().setUint32(a, 0, true), view().setUint32(b, 0, true), 0);
const wasi = {
  random_get(ptr, len) {
    crypto.getRandomValues(mem().subarray(ptr, ptr + len));
    return 0;
  },
  clock_time_get(_id, _precision, out) {
    view().setBigUint64(out, BigInt(Date.now()) * 1_000_000n, true);
    return 0;
  },
  clock_res_get(_id, out) {
    view().setBigUint64(out, 1_000_000n, true);
    return 0;
  },
  args_sizes_get: zero2,
  environ_sizes_get: zero2,
  args_get: () => 0,
  environ_get: () => 0,
  fd_prestat_get: () => EBADF,
  proc_exit(code) {
    throw new Error(`wasm proc_exit(${code})`);
  },
};
for (const { module, name } of WebAssembly.Module.imports(mod)) {
  if (module === "wasi_snapshot_preview1") wasi[name] ??= () => ENOSYS;
}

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
    mem().set(req, x.alloc(req.length));
    const status = x.handle();
    const m = mem();
    const type = dec.decode(m.subarray(x.type_ptr(), x.type_ptr() + x.type_len()));
    const body = dec.decode(m.subarray(x.body_ptr(), x.body_ptr() + x.body_len()));
    return new Response(body, { status, headers: { "content-type": type } });
  },
};
