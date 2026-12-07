// Minimal WASI preview1 shim: stdin from a byte array, captured stdout,
// clock from Date.now(), entropy from crypto.getRandomValues().
class Exit {
  constructor(code) {
    this.code = code;
  }
}

export function makeWasi(stdin) {
  let memory;
  let inPos = 0;
  const out = [];
  const view = () => new DataView(memory.buffer);
  const u8 = () => new Uint8Array(memory.buffer);
  const wasi = {
    environ_sizes_get(countPtr, sizePtr) {
      view().setUint32(countPtr, 0, true);
      view().setUint32(sizePtr, 0, true);
      return 0;
    },
    environ_get: () => 0,
    clock_time_get(_id, _precision, outPtr) {
      view().setBigUint64(outPtr, BigInt(Date.now()) * 1000000n, true);
      return 0;
    },
    random_get(ptr, len) {
      crypto.getRandomValues(u8().subarray(ptr, ptr + len));
      return 0;
    },
    fd_close: () => 0,
    fd_fdstat_get(_fd, ptr) {
      u8().fill(0, ptr, ptr + 24);
      view().setUint8(ptr, 2); // character device
      return 0;
    },
    fd_seek: () => 70, // ESPIPE
    fd_read(fd, iovs, iovsLen, nreadPtr) {
      const v = view();
      let n = 0;
      for (let i = 0; i < iovsLen && fd === 0; i++) {
        const ptr = v.getUint32(iovs + i * 8, true);
        const len = v.getUint32(iovs + i * 8 + 4, true);
        const chunk = stdin.subarray(inPos, inPos + len);
        u8().set(chunk, ptr);
        inPos += chunk.length;
        n += chunk.length;
        if (chunk.length < len) break;
      }
      v.setUint32(nreadPtr, n, true);
      return 0;
    },
    fd_write(fd, iovs, iovsLen, nwrittenPtr) {
      const v = view();
      let n = 0;
      for (let i = 0; i < iovsLen; i++) {
        const ptr = v.getUint32(iovs + i * 8, true);
        const len = v.getUint32(iovs + i * 8 + 4, true);
        if (fd === 1) out.push(u8().slice(ptr, ptr + len));
        n += len;
      }
      v.setUint32(nwrittenPtr, n, true);
      return 0;
    },
    proc_exit(code) {
      throw new Exit(code);
    },
  };
  return {
    imports: { wasi_snapshot_preview1: wasi },
    setMemory(m) {
      memory = m;
    },
    // Runs _start and returns captured stdout as a string.
    run(start) {
      try {
        start();
      } catch (e) {
        if (!(e instanceof Exit)) throw e;
        if (e.code !== 0) throw new Error(`exit code ${e.code}`);
      }
      return new TextDecoder().decode(new Uint8Array(out.flatMap((b) => [...b])));
    },
  };
}

// Splits the guest's "STATUS\nCONTENT-TYPE\nBODY" output into a Response.
export function toResponse(text) {
  const a = text.indexOf("\n");
  const b = text.indexOf("\n", a + 1);
  return new Response(text.slice(b + 1), {
    status: Number(text.slice(0, a)),
    headers: { "content-type": text.slice(a + 1, b) },
  });
}
