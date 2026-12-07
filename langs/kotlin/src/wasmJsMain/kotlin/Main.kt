import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable
data class Message(val message: String)

@OptIn(kotlin.js.ExperimentalJsExport::class)
@JsExport
fun body(): String = Json.encodeToString(Message("hello world"))

fun main() {}
