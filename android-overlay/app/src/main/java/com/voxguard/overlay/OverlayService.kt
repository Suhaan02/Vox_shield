package com.voxguard.overlay

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.view.LayoutInflater
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.util.UUID

/**
 * Displays the floating side pop-up (TYPE_APPLICATION_OVERLAY) positioned along
 * the upper-right edge so it never blocks the Google Phone dialer's Accept, Mute,
 * Speaker, or End Call buttons.
 *
 * Collapsible between:
 *  - Compact status pill
 *  - Full expanded verification card (Scanning / Tier 1 Spam / Tier 2 High-Risk)
 */
class OverlayService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var windowManager: WindowManager? = null
    private var overlayView: View? = null
    private var layoutParams: WindowManager.LayoutParams? = null
    private var audioCapture: SpeakerphoneAudioCapture? = null

    private var isExpanded = true
    private var currentCallId = UUID.randomUUID().toString()
    private var currentCallerNumber = "Unknown Caller"
    private var currentResult = VoxGuardResult.SCANNING_DEFAULT
    private var safeWordStatus = "not_asked"
    private var previewStateIndex = 0

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_START_CALL, ACTION_TEST_PREVIEW -> {
                if (!Settings.canDrawOverlays(this)) {
                    stopSelf()
                    return START_NOT_STICKY
                }
                val isPreview = intent.getBooleanExtra(EXTRA_PREVIEW_MODE, false)
                currentCallerNumber = intent.getStringExtra(EXTRA_CALLER_NUMBER) ?: "Unknown Caller"
                currentCallId = UUID.randomUUID().toString()
                safeWordStatus = "not_asked"
                currentResult = VoxGuardResult.SCANNING_DEFAULT
                isExpanded = true

                val micAllowed = startForegroundSafe(enableMicType = !isPreview && hasMicPermission())
                showOverlay()
                renderState(currentResult)

                if (!isPreview && micAllowed) {
                    startAudioStreaming()
                } else if (!isPreview && hasMicPermission()) {
                    // Android 15 held back background mic FGS — show helpful hint on the overlay card
                    currentResult = currentResult.copy(
                        reason = "Unknown caller detected (overlay active).",
                        suggestedAction = "Answer on speakerphone & tap card if mic stays muted."
                    )
                    renderState(currentResult)
                }
            }
        }
        return START_NOT_STICKY
    }

    private fun hasMicPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
    }

    private fun startForegroundSafe(enableMicType: Boolean): Boolean {
        val manager = getSystemService(NotificationManager::class.java)
        val channel = NotificationChannel(
            CHANNEL_ID,
            "VoxGuard Call Defense",
            NotificationManager.IMPORTANCE_LOW
        )
        manager.createNotificationChannel(channel)

        val notification: Notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("VoxGuard Active")
            .setContentText("Screening $currentCallerNumber")
            .setOngoing(true)
            .build()

        // Android 14/15 blocks starting FGS with type=microphone from a background CallScreeningService.
        // Always start safely with SPECIAL_USE first so the floating overlay NEVER crashes on incoming calls,
        // then upgrade to MICROPHONE if allowed.
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            try {
                if (enableMicType) {
                    startForeground(
                        NOTIFICATION_ID,
                        notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE or
                            ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
                    )
                    true
                } else {
                    startForeground(
                        NOTIFICATION_ID,
                        notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                    )
                    false
                }
            } catch (exc: Exception) {
                Log.w(TAG, "Mic FGS blocked in background (${exc.message}); falling back to overlay-only FGS")
                try {
                    startForeground(
                        NOTIFICATION_ID,
                        notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                    )
                } catch (inner: Exception) {
                    Log.e(TAG, "SPECIAL_USE FGS fallback failed: ${inner.message}")
                }
                false
            }
        } else {
            try {
                startForeground(NOTIFICATION_ID, notification)
                enableMicType
            } catch (_: Exception) {
                false
            }
        }
    }

    private fun showOverlay() {
        if (overlayView != null) return

        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        val view = LayoutInflater.from(this).inflate(R.layout.overlay_hud, null)

        val widthPx = (272 * resources.displayMetrics.density).toInt()
        val topMarginPx = (112 * resources.displayMetrics.density).toInt()

        val params = WindowManager.LayoutParams(
            widthPx,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            // Dock cleanly at upper-right edge so bottom dialer controls are never blocked
            gravity = Gravity.TOP or Gravity.END
            x = (12 * resources.displayMetrics.density).toInt()
            y = topMarginPx
        }

        layoutParams = params
        overlayView = view
        bindInteractions(view, params)
        windowManager?.addView(view, params)
    }

    private fun bindInteractions(view: View, params: WindowManager.LayoutParams) {
        val pillContainer = view.findViewById<View>(R.id.pillContainer)
        val btnCollapse = view.findViewById<View>(R.id.btnCollapse)
        val btnDismiss = view.findViewById<Button>(R.id.btnDismiss)
        val btnSafeWordPass = view.findViewById<Button>(R.id.btnSafeWordPass)
        val btnSafeWordFail = view.findViewById<Button>(R.id.btnSafeWordFail)
        val btnCallbackPrompt = view.findViewById<Button>(R.id.btnCallbackPrompt)
        val btnCyclePreview = view.findViewById<TextView>(R.id.btnCyclePreview)

        // Tap pill to expand
        pillContainer.setOnClickListener {
            isExpanded = true
            renderState(currentResult)
        }

        // Collapse card to compact status pill
        btnCollapse.setOnClickListener {
            isExpanded = false
            renderState(currentResult)
        }

        // Dismiss overlay
        btnDismiss.setOnClickListener { stopSelf() }

        // High-risk safe word verification buttons -> notify FastAPI /analyze
        btnSafeWordPass.setOnClickListener {
            safeWordStatus = "passed"
            currentResult = currentResult.copy(
                tier = "safe",
                reason = "Family safe-word PASSED — caller verified.",
                suggestedAction = "Continue call normally."
            )
            renderState(currentResult)
        }

        btnSafeWordFail.setOnClickListener {
            safeWordStatus = "failed"
            serviceScope.launch {
                val url = VoxGuardPrefs.getBackendUrl(this@OverlayService)
                val res = VoxGuardApiClient.analyzeTranscript(
                    baseUrl = url,
                    text = "Safe word check failed during emergency call.",
                    callId = currentCallId,
                    callerUnknown = true,
                    safeWordStatus = "failed"
                )
                currentResult = res.getOrElse {
                    currentResult.copy(
                        tier = "high_risk",
                        confidence = 96,
                        acousticRiskScore = maxOf(86, currentResult.acousticRiskScore),
                        urgencyFlag = true,
                        reason = "Safe-word FAILED — probable voice clone.",
                        suggestedAction = "Hang up & call back on saved number."
                    )
                }
                renderState(currentResult)
            }
        }

        btnCallbackPrompt.setOnClickListener {
            stopSelf()
        }

        // Handy preview switcher right inside the test card so you can inspect all 3 visual states
        btnCyclePreview.setOnClickListener {
            previewStateIndex = (previewStateIndex + 1) % 3
            currentResult = when (previewStateIndex) {
                0 -> VoxGuardResult.SCANNING_DEFAULT
                1 -> VoxGuardResult(
                    tier = "spam",
                    spamTag = "Real Estate / Plot",
                    confidence = 91,
                    acousticRiskScore = 22,
                    detectedLanguage = "Hinglish",
                    claimedLocation = "Noida International Airport",
                    urgencyFlag = false,
                    reason = "Unsolicited real estate / plot cold pitch.",
                    suggestedAction = "Decline politely & dismiss."
                )
                else -> VoxGuardResult(
                    tier = "high_risk",
                    spamTag = null,
                    confidence = 95,
                    acousticRiskScore = 91,
                    detectedLanguage = "Hinglish",
                    claimedLocation = "MG Road Metro",
                    urgencyFlag = true,
                    reason = "Urgent family emergency / voice-clone pattern.",
                    suggestedAction = "Ask safe word or hang up & call back."
                )
            }
            renderState(currentResult)
        }

        // Allow subtle vertical dragging on the header so user can adjust placement over any dialer
        var initialY = 0
        var initialTouchY = 0f
        val dragHandle = view.findViewById<View>(R.id.cardHeader)
        dragHandle.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialY = params.y
                    initialTouchY = event.rawY
                    false
                }
                MotionEvent.ACTION_MOVE -> {
                    params.y = (initialY + (event.rawY - initialTouchY).toInt()).coerceAtLeast(48)
                    windowManager?.updateViewLayout(view, params)
                    true
                }
                else -> false
            }
        }
    }

    private fun renderState(result: VoxGuardResult) {
        val view = overlayView ?: return
        val params = layoutParams ?: return

        val pillContainer = view.findViewById<LinearLayout>(R.id.pillContainer)
        val cardContainer = view.findViewById<LinearLayout>(R.id.cardContainer)

        val pillLabel = view.findViewById<TextView>(R.id.pillLabel)
        val pillMeta = view.findViewById<TextView>(R.id.pillMeta)

        val tvTitle = view.findViewById<TextView>(R.id.tvStateTitle)
        val tvLang = view.findViewById<TextView>(R.id.tvLangBadge)
        val tvCaller = view.findViewById<TextView>(R.id.tvCallerSub)
        val tvTag = view.findViewById<TextView>(R.id.tvSpamTag)
        val tvReason = view.findViewById<TextView>(R.id.tvReason)
        val tvAction = view.findViewById<TextView>(R.id.tvAction)
        val tvAcoustic = view.findViewById<TextView>(R.id.tvAcousticScore)
        val pbAcoustic = view.findViewById<ProgressBar>(R.id.pbAcoustic)
        val tvLocation = view.findViewById<TextView>(R.id.tvLocationMismatch)
        val tier2Modules = view.findViewById<LinearLayout>(R.id.tier2Modules)
        val btnDismiss = view.findViewById<Button>(R.id.btnDismiss)

        tvCaller.text = currentCallerNumber
        tvLang.text = result.detectedLanguage
        tvReason.text = result.reason
        tvAction.text = result.suggestedAction
        tvAcoustic.text = "${result.acousticRiskScore}/100"
        pbAcoustic.progress = result.acousticRiskScore
        tvLocation.text = if (result.claimedLocation != null) {
            "Claimed: ${result.claimedLocation} (UNVERIFIED)"
        } else {
            "Location: None stated"
        }

        if (!isExpanded) {
            pillContainer.visibility = View.VISIBLE
            cardContainer.visibility = View.GONE
            params.width = WindowManager.LayoutParams.WRAP_CONTENT
            when (result.tier) {
                "high_risk" -> {
                    pillContainer.setBackgroundResource(R.drawable.bg_pill_high_risk)
                    pillLabel.text = "HIGH RISK"
                    pillMeta.text = "${result.confidence}% · ${result.detectedLanguage}"
                }
                "spam" -> {
                    pillContainer.setBackgroundResource(R.drawable.bg_pill_spam)
                    pillLabel.text = "SPAM"
                    pillMeta.text = "${result.confidence}% · ${result.detectedLanguage}"
                }
                else -> {
                    pillContainer.setBackgroundResource(R.drawable.bg_pill_scanning)
                    pillLabel.text = "SCANNING"
                    pillMeta.text = result.detectedLanguage
                }
            }
            windowManager?.updateViewLayout(view, params)
            return
        }

        pillContainer.visibility = View.GONE
        cardContainer.visibility = View.VISIBLE
        params.width = (272 * resources.displayMetrics.density).toInt()

        when (result.tier) {
            "high_risk" -> {
                cardContainer.setBackgroundResource(R.drawable.bg_card_high_risk)
                tvTitle.text = "High-Risk Alert"
                tvTitle.setTextColor(ContextCompat.getColor(this, R.color.vg_red_text))
                tvTag.visibility = View.VISIBLE
                tvTag.text = "TIER 2 · ${result.confidence}% MATCH"
                tier2Modules.visibility = View.VISIBLE
                btnDismiss.text = "End & Dismiss"
            }
            "spam" -> {
                cardContainer.setBackgroundResource(R.drawable.bg_card_spam)
                tvTitle.text = "Likely Spam"
                tvTitle.setTextColor(ContextCompat.getColor(this, R.color.vg_amber_text))
                tvTag.visibility = View.VISIBLE
                tvTag.text = "Tag: ${result.spamTag ?: "Cold Pitch"} (${result.confidence}%)"
                tier2Modules.visibility = View.GONE
                btnDismiss.text = "Polite Decline & Dismiss"
            }
            else -> {
                cardContainer.setBackgroundResource(R.drawable.bg_card_scanning)
                tvTitle.text = if (result.tier == "safe") "Verified Safe" else "Scanning Call…"
                tvTitle.setTextColor(ContextCompat.getColor(this, R.color.vg_slate_900))
                tvTag.visibility = View.GONE
                tier2Modules.visibility = View.GONE
                btnDismiss.text = "Hide Overlay"
            }
        }

        windowManager?.updateViewLayout(view, params)
    }

    private fun startAudioStreaming() {
        audioCapture?.stop()
        val capture = SpeakerphoneAudioCapture(
            onAudioChunk = { wavBytes, sourceUsed ->
                Log.d(TAG, "Captured ${wavBytes.size}B WAV chunk ($sourceUsed)")
                serviceScope.launch {
                    val url = VoxGuardPrefs.getBackendUrl(this@OverlayService)
                    val response = VoxGuardApiClient.analyzeAudioChunk(
                        baseUrl = url,
                        wavBytes = wavBytes,
                        callId = currentCallId,
                        callerUnknown = true,
                        safeWordStatus = safeWordStatus
                    )
                    response.onSuccess { result ->
                        currentResult = result
                        if (result.tier == "high_risk" || result.tier == "spam") {
                            isExpanded = true
                        }
                        renderState(result)
                    }.onFailure { err ->
                        Log.w(TAG, "Backend /analyze error: ${err.message}")
                    }
                }
            },
            onError = { msg ->
                Log.w(TAG, msg)
            }
        )
        audioCapture = capture
        capture.start()
    }

    override fun onDestroy() {
        audioCapture?.stop()
        audioCapture = null
        overlayView?.let {
            try {
                windowManager?.removeView(it)
            } catch (_: Exception) {
            }
        }
        overlayView = null
        serviceScope.cancel()
        super.onDestroy()
    }

    companion object {
        private const val TAG = "VoxGuardOverlaySvc"
        private const val CHANNEL_ID = "voxguard_overlay_channel"
        private const val NOTIFICATION_ID = 4041

        const val ACTION_START_CALL = "com.voxguard.overlay.ACTION_START_CALL"
        const val ACTION_TEST_PREVIEW = "com.voxguard.overlay.ACTION_TEST_PREVIEW"
        const val ACTION_STOP = "com.voxguard.overlay.ACTION_STOP"
        const val EXTRA_CALLER_NUMBER = "extra_caller_number"
        const val EXTRA_PREVIEW_MODE = "extra_preview_mode"
    }
}
