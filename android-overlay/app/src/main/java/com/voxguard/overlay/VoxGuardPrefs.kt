package com.voxguard.overlay

import android.content.Context

object VoxGuardPrefs {
    private const val PREFS_NAME = "voxguard_prefs"
    private const val KEY_BACKEND_URL = "backend_url"
    private const val KEY_LAST_EVENT = "last_call_event"
    const val DEFAULT_BACKEND_URL = "http://192.168.1.100:8000"

    fun getBackendUrl(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_BACKEND_URL, DEFAULT_BACKEND_URL) ?: DEFAULT_BACKEND_URL
        return raw.trim().trimEnd('/')
    }

    fun setBackendUrl(context: Context, url: String) {
        val clean = url.trim().trimEnd('/')
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_BACKEND_URL, clean.ifEmpty { DEFAULT_BACKEND_URL })
            .apply()
    }

    fun getLastEvent(context: Context): String {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_LAST_EVENT, "No real calls screened yet")
            ?: "No real calls screened yet"
    }

    fun setLastEvent(context: Context, message: String) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_LAST_EVENT, message)
            .apply()
    }
}
