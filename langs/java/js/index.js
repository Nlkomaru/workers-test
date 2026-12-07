// Hand-written loader for the TeaVM WebAssembly GC module. TeaVM's own
// runtime (wasm-gc-runtime.js) compiles from bytes / fetches and builds its
// JSO glue with `new Function`, all of which Workers forbid. This file
// instantiates the statically imported module directly, supplies the imports
// the program actually uses, and stubs every other declared import to throw.
import wasm from "./hello.wasm";

const section = (name) => {
  const s = WebAssembly.Module.customSections(wasm, name);
  return s.length ? JSON.parse(new TextDecoder().decode(s[0])) : {};
};
const mem = section("teavm.memoryRequirements");
const align = (a, shift) => (((a - 1) >> shift) + 1) << shift;
const i32 = (v) => new WebAssembly.Global({ value: "i32", mutable: false }, v);
const unreachable = (name) => () => {
  throw new Error("unexpected TeaVM import call: " + name);
};

const imports = {
  env: {
    memory: new WebAssembly.Memory({ initial: Math.max(mem.min ?? 0, 1), maximum: 32768 }),
  },
  teavmMemory: {
    heapOffset: i32(align(mem.dataSize ?? 0, 8)),
    maxSize: i32((1 << 31) - 1),
    notifyHeapResized() {},
  },
  // No js-string builtins for statically imported modules: polyfill them.
  "wasm:js-string": {
    fromCharCode: (c) => String.fromCharCode(c),
    concat: (a, b) => a + b,
    charCodeAt: (s, i) => s.charCodeAt(i),
    length: (s) => s.length,
    substring: (s, a, b) => s.substring(a, b),
    fromCharCodeArray: unreachable("fromCharCodeArray"),
    intoCharCodeArray: unreachable("intoCharCodeArray"),
  },
  teavmDate: { currentTimeMillis: () => Date.now() },
  // java.util.Random's default seed comes from Math.random() via this import.
  teavmMath: Math,
  teavm: { takeStackTrace: () => null, decorateException() {} },
  // JSO interop used by the @JSExport entry point and its String
  // conversions. TeaVM's runtime builds several of these with `new Function`,
  // which Workers forbid, so provide eval-free equivalents.
  teavmJso: {
    createClass: () => function JavaObject() {},
    defineFunction: (fn) => fn,
    defineStaticMethod: (cls, name, fn) => {
      cls[name] = fn;
    },
    createFunction1: (arg, body) => {
      if (body === "return " + arg + ";") return (x) => x;
      throw new Error("unsupported TeaVM JS body: " + body);
    },
    callFunction1: (fn, a) => fn(a),
    isUndefined: (o) => o === undefined,
    getProperty: (o, k) => o[k],
    global: (name) => globalThis[name],
    instanceOf: (v, t) => v instanceof t,
    callMethod0: (o, m) => (o !== null ? o[m]() : globalThis[m]()),
    stringBuiltinsSupported: () => 0,
  },
};
// Stub every other declared function import (JSO interop, etc.).
for (const { module, name, kind } of WebAssembly.Module.imports(wasm)) {
  const m = (imports[module] ??= {});
  if (kind === "function" && !(name in m)) {
    m[name] = unreachable(module + "." + name);
  }
}

let handle;

export default {
  fetch(request) {
    // Instantiate lazily: the start function must not run at global scope.
    handle ??= new WebAssembly.Instance(wasm, imports).exports.handle.value;
    const out = handle(request.method, request.url);
    const a = out.indexOf("\n");
    const b = out.indexOf("\n", a + 1);
    return new Response(out.slice(b + 1), {
      status: Number(out.slice(0, a)),
      headers: { "content-type": out.slice(a + 1, b) },
    });
  },
};
