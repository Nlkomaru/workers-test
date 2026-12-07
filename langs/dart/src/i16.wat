;; Reads one element of a WasmGC (array (mut i16)), which JS cannot do itself.
;; Used by the wasm:js-string polyfill in index.js: workerd compiles statically
;; imported modules without the js-string builtins option, so dart2wasm's
;; `wasm:js-string` imports must be provided as ordinary JS functions.
(module
  (type $i16 (array (mut i16)))
  (func (export "get") (param $a (ref $i16)) (param $i i32) (result i32)
    (array.get_u $i16 (local.get $a) (local.get $i))))
