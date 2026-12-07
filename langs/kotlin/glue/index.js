// Worker entry: instantiate the statically imported Kotlin/Wasm module with the
// compiler-generated import object (lazily, inside the first request, since
// Workers forbid random values and timers at global scope) and forward fetch
// to the Kotlin `fetch(request): Promise<Response>` export (Ktor + WorkersEngine).
import mod from "./hello.wasm";
import { importObject } from "./hello.import-object.mjs";

let exports;

export default {
  fetch(request) {
    if (!exports) {
      exports = new WebAssembly.Instance(mod, importObject).exports;
      exports._start();
    }
    return exports.fetch(request);
  },
};
