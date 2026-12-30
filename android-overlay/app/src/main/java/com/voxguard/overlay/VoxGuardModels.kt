package com.voxguard.overlay

import org.json.JSONObject

/**
 * Exact 9-key VoxGuard JSON contract shared across Phase 1 React Simulator,
 * Phase 2 FastAPI Backend, and Android Overlay.
 */
data class VoxGuardResult(
    val tier: String,               // "safe" | "scanning" | "spam" | "high_risk"
    val spamTag: String?,           // "Real Estate / Plot" | ... | null
    val confidence: Int,            // 0..100
    val acousticRiskScore: Int,     // 0..100
    val detectedLanguage: String,   // "EN" | "HI" | "Hinglish"
    val claimedLocation: String?,   // string or null
    val urgencyFlag: Boolean,
    val reason: String,
    val suggestedAction: String
) {
    companion object {
        val SCANNING_DEFAULT = VoxGuardResult(
            tier = "scanning",
            spamTag = null,
            confidence = 0,
            acousticRiskScore = 14,
            detectedLanguage = "EN",
            claimedLocation = null,
            urgencyFlag = false,
            reason = "Monitoring live speech & vocal acoustics.",
            suggestedAction = "Switch to speakerphone for best screening."
        )

        fun fromJson(raw: String): VoxGuardResult {
            val obj = JSONObject(raw)
            val spamTagRaw = if (obj.isNull("spamTag")) null else obj.optString("spamTag", "").ifBlank { null }
            val locationRaw = if (obj.isNull("claimedLocation")) null else obj.optString("claimedLocation", "").ifBlank { null }
            return VoxGuardResult(
                tier = obj.optString("tier", "scanning"),
                spamTag = spamTagRaw,
                confidence = obj.optInt("confidence", 0).coerceIn(0, 100),
                acousticRiskScore = obj.optInt("acousticRiskScore", 0).coerceIn(0, 100),
                detectedLanguage = obj.optString("detectedLanguage", "EN"),
                claimedLocation = locationRaw,
                urgencyFlag = obj.optBoolean("urgencyFlag", false),
                reason = obj.optString("reason", "Analyzing call cues."),
                suggestedAction = obj.optString("suggestedAction", "Stay alert before sharing info.")
            )
        }
    }
}
