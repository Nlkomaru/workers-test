// Bare variant: hand-written JSON string, no kotlinx.serialization.
@OptIn(kotlin.js.ExperimentalJsExport::class)
@JsExport
fun body(): String = "{\"message\":\"hello world\"}"

fun main() {}
