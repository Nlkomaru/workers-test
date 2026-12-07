// Worker entry: instantiate the statically imported dart2wasm module once,
// run Dart main() (which registers globalThis.__aimFetch via aim_workers),
// then forward every fetch to it. Based on dart-forge/aim examples/workers-sample.
import mod from "./main.wasm";
import i16 from "./i16.wasm";
import { CompiledApp } from "./main.mjs";

// workerd compiles `import x from "*.wasm"` without `{builtins: ["js-string"]}`,
// so the `wasm:js-string` imports become ordinary imports. Polyfill them;
// reading a WasmGC i16 array needs the tiny i16.wasm helper.
function jsStringPolyfill() {
  const { get } = new WebAssembly.Instance(i16).exports;
  return {
    fromCharCodeArray(a, start, end) {
      let s = "";
      for (let i = start; i < end; i++) s += String.fromCharCode(get(a, i));
      return s;
    },
    concat: (a, b) => a + b,
    equals: (a, b) => (a === b ? 1 : 0),
    test: (s) => (typeof s === "string" ? 1 : 0),
    length: (s) => s.length,
    charCodeAt: (s, i) => s.charCodeAt(i),
    substring: (s, start, end) => s.substring(start, end),
  };
}

let ready;

async function init() {
  const app = await new CompiledApp(mod, {}).instantiate({ "wasm:js-string": jsStringPolyfill() });
  app.invokeMain();
}

export default {
  async fetch(request, env, ctx) {
    ready ??= init();
    try {
      await ready;
    } catch (e) {
      ready = undefined;
      throw e;
    }
    return globalThis.__aimFetch(request, env, ctx);
  },
};
