@file:OptIn(ExperimentalWasmJsInterop::class, InternalAPI::class)

package workers.ktor

import io.ktor.events.Events
import io.ktor.http.Headers
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.Parameters
import io.ktor.http.Url
import io.ktor.http.content.OutgoingContent
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationEnvironment
import io.ktor.server.engine.ApplicationEngine
import io.ktor.server.engine.ApplicationEngineFactory
import io.ktor.server.engine.BaseApplicationCall
import io.ktor.server.engine.BaseApplicationEngine
import io.ktor.server.engine.BaseApplicationRequest
import io.ktor.server.engine.BaseApplicationResponse
import io.ktor.server.request.RequestCookies
import io.ktor.http.RequestConnectionPoint
import io.ktor.server.response.ResponseHeaders
import io.ktor.utils.io.ByteChannel
import io.ktor.utils.io.ByteReadChannel
import io.ktor.utils.io.ByteWriteChannel
import io.ktor.utils.io.InternalAPI
import io.ktor.utils.io.readRemaining
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.async
import kotlinx.coroutines.await
import kotlinx.coroutines.coroutineScope
import kotlinx.io.readByteArray
import org.khronos.webgl.ArrayBuffer
import org.khronos.webgl.Int8Array
import org.khronos.webgl.toByteArray
import org.khronos.webgl.toInt8Array
import org.w3c.fetch.Request
import org.w3c.fetch.Response
import org.w3c.fetch.ResponseInit
import org.w3c.fetch.Headers as JsHeaders

/**
 * Ktor [ApplicationEngine] that serves Cloudflare Workers `fetch` events instead of listening on a socket.
 *
 * ```
 * val server = embeddedServer(Workers) { routing { ... } }
 * @JsExport fun fetch(request: Request) = GlobalScope.promise { server.handle(request) }
 * ```
 * Request and response bodies are buffered (no streaming).
 */
object Workers : ApplicationEngineFactory<WorkersEngine, WorkersEngine.Configuration> {
    override fun configuration(configure: WorkersEngine.Configuration.() -> Unit) =
        WorkersEngine.Configuration().apply(configure)

    override fun create(
        environment: ApplicationEnvironment,
        monitor: Events,
        developmentMode: Boolean,
        configuration: WorkersEngine.Configuration,
        applicationProvider: () -> Application,
    ) = WorkersEngine(environment, monitor, developmentMode, applicationProvider)
}

class WorkersEngine(
    environment: ApplicationEnvironment,
    monitor: Events,
    developmentMode: Boolean,
    private val applicationProvider: () -> Application,
) : BaseApplicationEngine(environment, monitor, developmentMode) {
    class Configuration : BaseApplicationEngine.Configuration()

    override fun start(wait: Boolean): ApplicationEngine {
        resolvedConnectorsDeferred.complete(emptyList())
        return this
    }

    override fun stop(gracePeriodMillis: Long, timeoutMillis: Long) {}

    /**
     * Runs one Workers request through the Ktor engine pipeline and returns the Workers response.
     * Errors outside the application pipeline are logged and answered with 500, so a Kotlin
     * exception never reaches the JS runtime as an opaque value.
     */
    suspend fun handle(request: Request): Response = try {
        coroutineScope {
            val body = if (request.method == "GET" || request.method == "HEAD") {
                ByteArray(0)
            } else {
                Int8Array(request.arrayBuffer().await<ArrayBuffer>()).toByteArray()
            }
            val call = WorkersCall(applicationProvider(), request, body, this)
            pipeline.execute(call, Unit)
            call.response.toResponse()
        }
    } catch (cause: Throwable) {
        environment.log.error("Unhandled error in WorkersEngine: ${cause.stackTraceToString()}")
        Response(null, ResponseInit(500, "Internal Server Error", emptyHeaders()))
    }
}

private class WorkersCall(
    application: Application,
    jsRequest: Request,
    body: ByteArray,
    val scope: CoroutineScope,
) : BaseApplicationCall(application) {
    override val request = WorkersRequest(this, jsRequest, body)
    override val response = WorkersResponse(this)
    override val coroutineContext get() = scope.coroutineContext

    init {
        putResponseAttribute()
    }
}

/** `new Headers()`: workerd rejects `new Headers(null)`, which is what `Headers(null)` from Kotlin passes. */
private fun emptyHeaders(): JsHeaders = js("new Headers()")

/** All `[name, value]` pairs of a JS `Headers` object. */
private fun headerEntries(headers: JsHeaders): JsArray<JsArray<JsString>> = js("Array.from(headers)")

private class WorkersRequest(
    call: WorkersCall,
    private val jsRequest: Request,
    body: ByteArray,
) : BaseApplicationRequest(call) {
    private val url = Url(jsRequest.url)

    override val engineHeaders: Headers = Headers.build {
        val entries = headerEntries(jsRequest.headers)
        for (i in 0 until entries.length) {
            val pair = entries[i]!!
            append(pair[0].toString(), pair[1].toString())
        }
    }
    override val engineReceiveChannel: ByteReadChannel = ByteReadChannel(body)
    override val queryParameters: Parameters get() = url.parameters
    override val rawQueryParameters: Parameters get() = url.parameters
    override val cookies = RequestCookies(this)

    override val local: RequestConnectionPoint = object : RequestConnectionPoint {
        override val scheme get() = url.protocol.name
        override val version get() = "HTTP/1.1"
        @Deprecated("Use localPort or serverPort instead", level = DeprecationLevel.ERROR)
        override val port get() = url.port
        override val localPort get() = url.port
        override val serverPort get() = url.port
        @Deprecated("Use localHost or serverHost instead", level = DeprecationLevel.ERROR)
        override val host get() = url.host
        override val localHost get() = url.host
        override val serverHost get() = url.host
        override val localAddress get() = url.host
        override val uri get() = url.encodedPathAndQuery
        override val method get() = HttpMethod.parse(jsRequest.method)
        override val remoteHost get() = remoteAddress
        override val remotePort get() = 0
        override val remoteAddress get() = jsRequest.headers.get("cf-connecting-ip") ?: ""
    }
}

private class WorkersResponse(private val workersCall: WorkersCall) : BaseApplicationResponse(workersCall) {
    private var statusCode = HttpStatusCode.OK
    private val headerList = mutableListOf<Pair<String, String>>()
    private var body: ByteArray? = null
    private var channelBody: Deferred<ByteArray>? = null

    override val headers = object : ResponseHeaders() {
        override fun engineAppendHeader(name: String, value: String) {
            headerList += name to value
        }
        override fun getEngineHeaderNames() = headerList.map { it.first }.distinct()
        override fun getEngineHeaderValues(name: String) =
            headerList.filter { it.first.equals(name, ignoreCase = true) }.map { it.second }
    }

    override fun setStatus(statusCode: HttpStatusCode) {
        this.statusCode = statusCode
    }

    override suspend fun respondFromBytes(bytes: ByteArray) {
        body = bytes
    }

    override suspend fun responseChannel(): ByteWriteChannel {
        val channel = ByteChannel()
        channelBody = workersCall.scope.async { channel.readRemaining().readByteArray() }
        return channel
    }

    override suspend fun respondUpgrade(upgrade: OutgoingContent.ProtocolUpgrade) {
        error("Protocol upgrades are not supported on Workers")
    }

    suspend fun toResponse(): Response {
        val bytes = body ?: channelBody?.await()
        val jsHeaders = emptyHeaders()
        headerList.forEach { (name, value) -> jsHeaders.append(name, value) }
        return Response(bytes?.toInt8Array(), ResponseInit(statusCode.value.toShort(), statusCode.description, jsHeaders))
    }
}
