package com.voxguard.overlay

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.BufferedOutputStream
import java.io.DataOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

/**
 * Lightweight client calling the Phase 2 FastAPI proxy: POST {BACKEND_URL}/analyze.
 * Supports both multipart WAV chunks and JSON transcript/safe-word updates.
 */
object VoxGuardApiClient {

    suspend fun analyzeAudioChunk(
        baseUrl: String,
        wavBytes: ByteArray,
        callId: String,
        callerUnknown: Boolean = true,
        safeWordStatus: String = "not_asked"
    ): Result<VoxGuardResult> = withContext(Dispatchers.IO) {
        runCatching {
            val boundary = "VoxGuard-${UUID.randomUUID()}"
            val endpoint = "${baseUrl.trimEnd('/')}/analyze"
            val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                doOutput = true
                connectTimeout = 4500
                readTimeout = 8500
                setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            }

            DataOutputStream(BufferedOutputStream(conn.outputStream)).use { out ->
                fun writeField(name: String, value: String) {
                    out.writeBytes("--$boundary\r\n")
                    out.writeBytes("Content-Disposition: form-data; name=\"$name\"\r\n\r\n")
                    out.writeBytes("$value\r\n")
                }

                writeField("callId", callId)
                writeField("callerUnknown", callerUnknown.toString())
                writeField("safeWordStatus", safeWordStatus)

                out.writeBytes("--$boundary\r\n")
                out.writeBytes("Content-Disposition: form-data; name=\"file\"; filename=\"chunk.wav\"\r\n")
                out.writeBytes("Content-Type: audio/wav\r\n\r\n")
                out.write(wavBytes)
                out.writeBytes("\r\n--$boundary--\r\n")
                out.flush()
            }

            val code = conn.responseCode
            val body = (if (code in 200..299) conn.inputStream else conn.errorStream)
                ?.bufferedReader()
                ?.use { it.readText() }
                .orEmpty()
            conn.disconnect()

            if (code !in 200..299) {
                error("Backend HTTP $code: $body")
            }
            VoxGuardResult.fromJson(body)
        }
    }

    suspend fun analyzeTranscript(
        baseUrl: String,
        text: String,
        callId: String,
        callerUnknown: Boolean = true,
        safeWordStatus: String = "not_asked"
    ): Result<VoxGuardResult> = withContext(Dispatchers.IO) {
        runCatching {
            val endpoint = "${baseUrl.trimEnd('/')}/analyze"
            val payload = JSONObject().apply {
                put("text", text)
                put("callId", callId)
                put("callerUnknown", callerUnknown)
                put("safeWordStatus", safeWordStatus)
            }.toString()

            val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                doOutput = true
                connectTimeout = 4000
                readTimeout = 7000
                setRequestProperty("Content-Type", "application/json")
            }

            conn.outputStream.bufferedWriter().use { it.write(payload) }

            val code = conn.responseCode
            val body = (if (code in 200..299) conn.inputStream else conn.errorStream)
                ?.bufferedReader()
                ?.use { it.readText() }
                .orEmpty()
            conn.disconnect()

            if (code !in 200..299) {
                error("Backend HTTP $code: $body")
            }
            VoxGuardResult.fromJson(body)
        }
    }
}
