package com.voxguard.overlay

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.ContactsContract
import android.provider.Settings
import android.telecom.Call
import android.telecom.CallScreeningService
import android.util.Log
import androidx.core.content.ContextCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Intercepts incoming calls via Android's official CallScreeningService.
 *  - Saved contact -> overlay stays dormant (never distracts trusted calls).
 *  - Unknown / unsaved number -> auto-starts OverlayService to slide in the HUD.
 */
class VoxGuardCallScreeningService : CallScreeningService() {

    override fun onScreenCall(callDetails: Call.Details) {
        // Always allow the call to ring normally — VoxGuard screens passively in Phase 2 alpha
        respondToCall(callDetails, CallResponse.Builder().build())

        val direction = callDetails.callDirection
        if (direction == Call.Details.DIRECTION_OUTGOING) return

        val phoneNumber = callDetails.handle?.schemeSpecificPart.orEmpty().trim()
        val displayNumber = phoneNumber.ifBlank { "Unknown / Hidden" }
        val stamp = SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())
        val isSaved = isNumberSavedInContacts(phoneNumber)

        Log.i(TAG, "onScreenCall: $displayNumber dir=$direction isSaved=$isSaved")

        if (isSaved) {
            VoxGuardPrefs.setLastEvent(this, "[$stamp] $displayNumber → SAVED (overlay dormant)")
            return
        }

        if (!Settings.canDrawOverlays(this)) {
            VoxGuardPrefs.setLastEvent(this, "[$stamp] $displayNumber → BLOCKED (no overlay permission)")
            return
        }

        val intent = Intent(this, OverlayService::class.java).apply {
            action = OverlayService.ACTION_START_CALL
            putExtra(OverlayService.EXTRA_CALLER_NUMBER, displayNumber)
            putExtra(OverlayService.EXTRA_PREVIEW_MODE, false)
        }

        try {
            ContextCompat.startForegroundService(this, intent)
            VoxGuardPrefs.setLastEvent(this, "[$stamp] $displayNumber → UNKNOWN (overlay launched)")
        } catch (exc: Exception) {
            Log.w(TAG, "startForegroundService failed, trying startService: ${exc.message}")
            try {
                startService(intent)
                VoxGuardPrefs.setLastEvent(this, "[$stamp] $displayNumber → UNKNOWN (fallback launch)")
            } catch (fallbackExc: Exception) {
                Log.e(TAG, "Overlay launch failed: ${fallbackExc.message}")
                VoxGuardPrefs.setLastEvent(this, "[$stamp] Launch error: ${fallbackExc.message}")
            }
        }
    }

    companion object {
        private const val TAG = "VoxGuardScreening"
    }

    private fun isNumberSavedInContacts(phoneNumber: String): Boolean {
        if (phoneNumber.isBlank()) return false
        val hasContactsPerm = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.READ_CONTACTS
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasContactsPerm) return false

        val lookupUri = Uri.withAppendedPath(
            ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
            Uri.encode(phoneNumber)
        )
        return try {
            contentResolver.query(
                lookupUri,
                arrayOf(ContactsContract.PhoneLookup._ID),
                null,
                null,
                null
            )?.use { cursor -> cursor.moveToFirst() } ?: false
        } catch (_: Exception) {
            false
        }
    }
}
