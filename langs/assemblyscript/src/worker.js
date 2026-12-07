import mod from "./hello.wasm";
import { instantiate } from "./hello.js";

const wasm = await instantiate(mod);

export default {
  fetch() {
    return new Response(wasm.body(), {
      headers: { "content-type": "application/json" },
    });
  },
};
