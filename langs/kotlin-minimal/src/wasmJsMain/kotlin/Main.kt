@file:OptIn(ExperimentalJsExport::class, ExperimentalWasmJsInterop::class, ExperimentalTime::class)

// Bare variant: hand-written routing, query parsing, JSON and date formatting.
// Randomness uses kotlin.random (stdlib) seeded from crypto.getRandomValues; the clock is kotlin.time.Clock.

import kotlin.random.Random
import kotlin.time.Clock
import kotlin.time.ExperimentalTime

/** Plain JS object `{ status, type, body }` handed back to the glue. */
external interface Res : JsAny

private fun res(status: Int, type: String, body: String): Res = js("({ status: status, type: type, body: body })")

private fun hostRandomInt(): Int = js("crypto.getRandomValues(new Int32Array(1))[0]")

private const val JSON = "application/json"

/** Value of the first `sides=` query parameter, or null if absent. */
private fun sidesParam(query: String): String? {
    for (pair in query.split('&')) {
        val eq = pair.indexOf('=')
        val key = if (eq < 0) pair else pair.substring(0, eq)
        if (key == "sides") return if (eq < 0) "" else pair.substring(eq + 1)
    }
    return null
}

private fun parseSides(raw: String?): Int? {
    if (raw == null) return 6
    if (raw.isEmpty() || raw.length > 7 || !raw.all { it in '0'..'9' }) return null
    return raw.toInt().takeIf { it in 1..1_000_000 }
}

private fun dice(query: String): Res {
    val sides = parseSides(sidesParam(query))
        ?: return res(400, JSON, "{\"error\":\"sides must be an integer in 1..=1000000\"}")
    val seed = (hostRandomInt().toLong() shl 32) or (hostRandomInt().toLong() and 0xFFFF_FFFFL)
    val value = Random(seed).nextInt(1, sides + 1)
    return res(200, JSON, "{\"sides\":$sides,\"value\":$value}")
}

private fun pad(n: Long, width: Int) = n.toString().padStart(width, '0')

/** Unix millis -> `YYYY-MM-DDTHH:MM:SS.sssZ` (civil-from-days, Howard Hinnant). */
private fun isoMillis(ms: Long): String {
    val days = ms.floorDiv(86_400_000L)
    val rem = ms - days * 86_400_000L
    val z = days + 719_468
    val era = z.floorDiv(146_097L)
    val doe = z - era * 146_097
    val yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365
    val doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
    val mp = (5 * doy + 2) / 153
    val d = doy - (153 * mp + 2) / 5 + 1
    val m = if (mp < 10) mp + 3 else mp - 9
    val y = yoe + era * 400 + if (m <= 2) 1 else 0
    return "${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}T${pad(rem / 3_600_000, 2)}:${pad(rem / 60_000 % 60, 2)}:" +
        "${pad(rem / 1000 % 60, 2)}.${pad(rem % 1000, 3)}Z"
}

@JsExport
fun handle(method: String, url: String): Res {
    if (method != "GET") return res(404, "text/plain", "not found")
    // url is absolute (scheme://host/path?query); skip past the authority.
    val pathStart = url.indexOf('/', url.indexOf("//") + 2).let { if (it < 0) url.length else it }
    val q = url.indexOf('?', pathStart)
    val path = if (q < 0) url.substring(pathStart) else url.substring(pathStart, q)
    val query = if (q < 0) "" else url.substring(q + 1).substringBefore('#')
    return when (path) {
        "/hello" -> res(200, JSON, "{\"message\":\"hello world\"}")
        "/dice" -> dice(query)
        "/time" -> res(200, "text/plain; charset=utf-8", isoMillis(Clock.System.now().toEpochMilliseconds()))
        else -> res(404, "text/plain", "not found")
    }
}

fun main() {}
