# kotlin-minimal

Bare Kotlin/Wasm variant of `../kotlin`. The only difference is the body: a hand-written JSON string literal instead
of kotlinx.serialization. Kotlin has no JSON library in its standard library; kotlinx.serialization is a separate
official library and is used in the main variant.

Toolchain, build (`pnpm run build`), setup (`setup.sh`), glue and wasm-opt flags are the same as `../kotlin`; see its README.

- Kotlin's compiler and binaryen remove almost everything here: the wasm is 184 B before the shared wasm-opt and 144 B after it,
  plus the 51 B `js-string-helper.wasm`.
- Most of what is left is the JS import object (~4.5 KB bundled).
