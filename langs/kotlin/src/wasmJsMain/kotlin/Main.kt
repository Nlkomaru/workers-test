@file:OptIn(ExperimentalJsExport::class, ExperimentalWasmJsInterop::class, DelicateCoroutinesApi::class)

import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.install
import io.ktor.server.engine.embeddedServer
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.response.respond
import io.ktor.server.response.respondText
import io.ktor.server.routing.get
import io.ktor.server.routing.routing
import kotlin.js.Promise
import kotlin.random.Random
import kotlin.time.Clock
import kotlinx.coroutines.DelicateCoroutinesApi
import kotlinx.coroutines.GlobalScope
import kotlinx.coroutines.promise
import kotlinx.serialization.Serializable
import org.w3c.fetch.Request
import workers.ktor.Workers
import workers.ktor.WorkersEngine

@Serializable data class Hello(val message: String)
@Serializable data class Dice(val sides: Int, val value: Int)
@Serializable data class ApiError(val error: String)

/** Host entropy: one 32-bit value from `crypto.getRandomValues`. */
private fun hostRandomInt(): Int = js("crypto.getRandomValues(new Int32Array(1))[0]")

private fun parseSides(raw: String?): Int? {
    if (raw == null) return 6
    if (raw.isEmpty() || raw.length > 7 || !raw.all { it in '0'..'9' }) return null
    return raw.toInt().takeIf { it in 1..1_000_000 }
}

/** `YYYY-MM-DDTHH:MM:SS.sssZ`: stdlib ISO-8601 `Instant.toString()`, padded to exactly 3 fraction digits. */
private fun isoMillis(): String {
    val iso = Clock.System.now().toString()
    val dot = iso.indexOf('.')
    return if (dot < 0) iso.dropLast(1) + ".000Z"
    else iso.substring(0, dot + 1) + iso.substring(dot + 1, iso.length - 1).padEnd(3, '0').take(3) + "Z"
}

private val server by lazy {
    embeddedServer(Workers) {
        install(ContentNegotiation) { json() }
        routing {
            get("/hello") { call.respond(Hello("hello world")) }
            get("/dice") {
                val sides = parseSides(call.request.queryParameters["sides"])
                    ?: return@get call.respond(HttpStatusCode.BadRequest, ApiError("sides must be an integer in 1..=1000000"))
                val seed = (hostRandomInt().toLong() shl 32) or (hostRandomInt().toLong() and 0xFFFF_FFFFL)
                call.respond(Dice(sides, Random(seed).nextInt(1, sides + 1)))
            }
            get("/time") { call.respondText(isoMillis(), ContentType.Text.Plain.withParameter("charset", "utf-8")) }
        }
    }
}

private var started = false

@JsExport
fun fetch(request: Request): Promise<JsAny?> = GlobalScope.promise {
    if (!started) {
        server.startSuspend()
        started = true
    }
    (server.engine as WorkersEngine).handle(request)
}

fun main() {}
