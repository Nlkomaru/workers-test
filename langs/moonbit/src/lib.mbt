///|
/// Builds the response body with MoonBit's builtin `Json`.
#export_name("body")
pub fn body() -> String {
  let json : Json = { "message": "hello world" }
  json.stringify()
}

///|
/// Length of `s` in UTF-16 code units (for the JS glue).
#export_name("str_len")
pub fn str_len(s : String) -> Int {
  s.length()
}

///|
/// UTF-16 code unit of `s` at `i` (for the JS glue).
#export_name("str_code_unit")
pub fn str_code_unit(s : String, i : Int) -> Int {
  s.code_unit_at(i).to_int()
}
