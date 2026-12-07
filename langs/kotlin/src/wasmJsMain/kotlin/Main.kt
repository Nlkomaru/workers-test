@file:OptIn(ExperimentalJsExport::class, ExperimentalWasmJsInterop::class, ExperimentalTime::class)

import io.ktor.http.Url
import kotlin.random.Random
import kotlin.time.Clock
import kotlin.time.ExperimentalTime
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable data class Hello(val message: String)
@Serializable data class Dice(val sides: Int, val value: Int)
@Serializable data class ApiError(val error: String)

/** Plain JS object `{ status, type, body }` handed back to the glue. */
external interface Res : JsAny

private fun res(status: Int, type: String, body: String): Res = js("({ status: status, type: type, body: body })")

/** Host entropy: one 32-bit value from `crypto.getRandomValues`. */
private fun hostRandomInt(): Int = js("crypto.getRandomValues(new Int32Array(1))[0]")

private const val JSON = "application/json"
private const val MAX_SIDES = 1_000_000

/**
 * `YYYY-MM-DDTHH:MM:SS.sssZ` via the stdlib ISO-8601 formatter (`Instant.toString`).
 * The host clock has millisecond precision, and `toString` omits a zero fraction,
 * so pad it to exactly three digits.
 */
private fun isoMillis(): String {
    val iso = Clock.System.now().toString() // e.g. 2026-12-07T07:50:39.933Z or ...:39Z
    val dot = iso.indexOf('.')
    return if (dot < 0) iso.dropLast(1) + ".000Z" else iso.substring(0, dot + 1) + iso.substring(dot + 1, iso.length - 1).padEnd(3, '0').take(3) + "Z"
}

private fun parseSides(raw: String?): Int? {
    if (raw == null) return 6
    if (raw.isEmpty() || raw.length > 7 || !raw.all { it in '0'..'9' }) return null
    return raw.toInt().takeIf { it in 1..MAX_SIDES }
}

private fun dice(raw: String?): Res {
    val sides = parseSides(raw)
        ?: return res(400, JSON, Json.encodeToString(ApiError("sides must be an integer in 1..=$MAX_SIDES")))
    val seed = (hostRandomInt().toLong() shl 32) or (hostRandomInt().toLong() and 0xFFFF_FFFFL)
    val value = Random(seed).nextInt(1, sides + 1)
    return res(200, JSON, Json.encodeToString(Dice(sides, value)))
}

@JsExport
fun handle(method: String, url: String): Res {
    if (method != "GET") return res(404, "text/plain", "not found")
    val u = Url(url)
    return when (u.encodedPath) {
        "/hello" -> res(200, JSON, Json.encodeToString(Hello("hello world")))
        "/dice" -> dice(u.parameters["sides"])
        "/time" -> res(200, "text/plain; charset=utf-8", isoMillis())
        else -> res(404, "text/plain", "not found")
    }
}

fun main() {}
