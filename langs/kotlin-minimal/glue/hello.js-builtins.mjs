// Replacement for the generated hello.js-builtins.mjs (JS polyfill of the
// `wasm:js-string` builtins). The generated file compiles a tiny GC helper
// module from bytes at load time, which Workers forbid; here the same helper
// is imported statically as a precompiled WebAssembly.Module.
import charCodeHelper from "./js-string-helper.wasm";

const helper = new WebAssembly.Instance(charCodeHelper).exports;

export const length = (s) => s.length;
export const concat = (a, b) => a + b;
export const charCodeAt = (s, i) => s.charCodeAt(i >>> 0);
export const substring = (s, start, end) => s.substring(start >>> 0, end >>> 0);
export const compare = (a, b) => (a === b ? 0 : a < b ? -1 : 1);
export const equals = (a, b) => (a === b ? 1 : 0);
export const fromCharCodeArray = (array, start, end) => {
  start >>>= 0;
  end >>>= 0;
  let result = "";
  for (let i = start; i < end; i++) result += String.fromCharCode(helper.a16_get(array, i));
  return result;
};
