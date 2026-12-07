// Worker entry: the workers-hs runtime instantiates the GHC wasm reactor
// (with its WASI shim and the JSFFI glue from post-link.mjs) and forwards fetch.
import wasmModule from "./hello.wasm";
import jsffi from "./ghc_wasm_jsffi.js";
import { makeWorker } from "workers-hs";

export default makeWorker(wasmModule, jsffi);
