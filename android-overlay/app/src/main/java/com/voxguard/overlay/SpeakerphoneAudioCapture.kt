package com.voxguard.overlay

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.util.Log
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Pluggable speakerphone audio capture pipe for Android 15 (Moto G86 Power / MediaTek HAL).
 *
 * Uses AudioSource.UNPROCESSED so Android's Acoustic Echo Cancellation (AEC) does NOT
 * strip out the caller's voice coming from the speakerphone. Falls back cleanly to
 * AudioSource.VOICE_RECOGNITION if the device HAL rejects UNPROCESSED.
 *
 * Emits a valid 16 kHz / 16-bit / mono WAV ByteArray every 3 seconds.
 */
class SpeakerphoneAudioCapture(
    private val sampleRate: Int = 16000,
    private val chunkDurationSec: Int = 3,
    private val onAudioChunk: (wavBytes: ByteArray, sourceUsed: String) -> Unit,
    private val onError: (String) -> Unit
) {
    private val running = AtomicBoolean(false)
    private var workerThread: Thread? = null
    private var audioRecord: AudioRecord? = null

    @SuppressLint("MissingPermission")
    fun start() {
        if (running.getAndSet(true)) return

        val channelConfig = AudioFormat.CHANNEL_IN_MONO
        val encoding = AudioFormat.ENCODING_PCM_16BIT
        val minBuf = AudioRecord.getMinBufferSize(sampleRate, channelConfig, encoding)
        val bufferSize = maxOf(minBuf * 2, sampleRate * 2) // >= 1s buffer

        // Preferred source: UNPROCESSED; fallback: VOICE_RECOGNITION
        var sourceName = "UNPROCESSED"
        var recorder = createRecorder(MediaRecorder.AudioSource.UNPROCESSED, channelConfig, encoding, bufferSize)
        if (recorder == null || recorder.state != AudioRecord.STATE_INITIALIZED) {
            recorder?.release()
            sourceName = "VOICE_RECOGNITION"
            recorder = createRecorder(MediaRecorder.AudioSource.VOICE_RECOGNITION, channelConfig, encoding, bufferSize)
        }

        if (recorder == null || recorder.state != AudioRecord.STATE_INITIALIZED) {
            recorder?.release()
            running.set(false)
            onError("AudioRecord could not initialize (check mic permission & HAL support).")
            return
        }

        audioRecord = recorder
        Log.i(TAG, "Starting speakerphone capture using AudioSource.$sourceName")

        workerThread = Thread({
            val chunkTargetBytes = sampleRate * 2 * chunkDurationSec // 16-bit mono
            val pcmBuffer = ByteArray(2048)
            val chunkStream = ByteArrayOutputStream(chunkTargetBytes)

            try {
                recorder.startRecording()
                while (running.get()) {
                    val read = recorder.read(pcmBuffer, 0, pcmBuffer.size)
                    if (read > 0) {
                        chunkStream.write(pcmBuffer, 0, read)
                        if (chunkStream.size() >= chunkTargetBytes) {
                            val wav = wrapPcmAsWav(chunkStream.toByteArray(), sampleRate, 1, 16)
                            chunkStream.reset()
                            onAudioChunk(wav, sourceName)
                        }
                    }
                }
            } catch (exc: Exception) {
                if (running.get()) {
                    onError("Audio capture interrupted: ${exc.message}")
                }
            } finally {
                try {
                    if (recorder.recordingState == AudioRecord.RECORDSTATE_RECORDING) {
                        recorder.stop()
                    }
                } catch (_: Exception) {
                }
                recorder.release()
                audioRecord = null
            }
        }, "VoxGuard-AudioCapture").apply { start() }
    }

    fun stop() {
        running.set(false)
        workerThread?.interrupt()
        workerThread = null
    }

    @SuppressLint("MissingPermission")
    private fun createRecorder(
        audioSource: Int,
        channelConfig: Int,
        encoding: Int,
        bufferSize: Int
    ): AudioRecord? {
        return try {
            AudioRecord(audioSource, sampleRate, channelConfig, encoding, bufferSize)
        } catch (_: Exception) {
            null
        }
    }

    private fun wrapPcmAsWav(
        pcmData: ByteArray,
        sampleRate: Int,
        channels: Int,
        bitsPerSample: Int
    ): ByteArray {
        val byteRate = sampleRate * channels * bitsPerSample / 8
        val blockAlign = channels * bitsPerSample / 8
        val totalDataLen = pcmData.size + 36
        val header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN).apply {
            put("RIFF".toByteArray())
            putInt(totalDataLen)
            put("WAVE".toByteArray())
            put("fmt ".toByteArray())
            putInt(16) // PCM chunk size
            putShort(1) // PCM format
            putShort(channels.toShort())
            putInt(sampleRate)
            putInt(byteRate)
            putShort(blockAlign.toShort())
            putShort(bitsPerSample.toShort())
            put("data".toByteArray())
            putInt(pcmData.size)
        }.array()

        return ByteArray(header.size + pcmData.size).also { out ->
            System.arraycopy(header, 0, out, 0, header.size)
            System.arraycopy(pcmData, 0, out, header.size, pcmData.size)
        }
    }

    companion object {
        private const val TAG = "VoxGuardCapture"
    }
}
