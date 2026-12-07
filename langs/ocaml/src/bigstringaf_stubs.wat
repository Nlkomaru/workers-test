;; bigstringaf (pulled in by uri -> angstrom) ships JS stubs for js_of_ocaml
;; but no Wasm stubs. Its blit primitives have the same signature as the
;; wasm_of_ocaml runtime's caml_bigstring_blit_*, so alias them.
(module
   (import "env" "caml_bigstring_blit_bytes_to_ba"
      (func $blit_from_bytes
         (param (ref eq)) (param (ref eq)) (param (ref eq)) (param (ref eq))
         (param (ref eq)) (result (ref eq))))
   (import "env" "caml_bigstring_blit_ba_to_bytes"
      (func $blit_to_bytes
         (param (ref eq)) (param (ref eq)) (param (ref eq)) (param (ref eq))
         (param (ref eq)) (result (ref eq))))
   (export "bigstringaf_blit_from_bytes" (func $blit_from_bytes))
   (export "bigstringaf_blit_to_bytes" (func $blit_to_bytes)))
