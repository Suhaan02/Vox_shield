package com.voxguard.overlay

import android.Manifest
import android.app.role.RoleManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

/**
 * Clean light-themed permission onboarding screen for Motorola Moto G86 Power (Android 15).
 * Includes 3 one-tap status rows + Backend LAN URL + "Test Floating Pop-Up Now" button.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var tvOverlayStatus: TextView
    private lateinit var tvRuntimeStatus: TextView
    private lateinit var tvLastCallEvent: TextView
    private lateinit var etBackendUrl: EditText

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        updateStatuses()
    }

    private val roleLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        updateStatuses()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        tvOverlayStatus = findViewById(R.id.tvOverlayStatus)
        tvRuntimeStatus = findViewById(R.id.tvRuntimeStatus)
        tvLastCallEvent = findViewById(R.id.tvLastCallEvent)
        etBackendUrl = findViewById(R.id.etBackendUrl)
        etBackendUrl.setText(VoxGuardPrefs.getBackendUrl(this))

        // Row 1: Overlay permission (SYSTEM_ALERT_WINDOW)
        findViewById<Button>(R.id.btnGrantOverlay).setOnClickListener {
            if (!Settings.canDrawOverlays(this)) {
                val intent = Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:$packageName")
                )
                startActivity(intent)
            } else {
                Toast.makeText(this, "Overlay permission already granted.", Toast.LENGTH_SHORT).show()
            }
        }

        // Row 2: Mic / Contacts / Phone + Set as Call Screening App
        findViewById<Button>(R.id.btnGrantRuntime).setOnClickListener {
            val needed = mutableListOf(
                Manifest.permission.RECORD_AUDIO,
                Manifest.permission.READ_CONTACTS,
                Manifest.permission.READ_PHONE_STATE
            )
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS)
            }
            permissionLauncher.launch(needed.toTypedArray())
            requestCallScreeningRole()
        }

        // Row 3: Save Backend LAN URL + Test Floating Pop-Up immediately
        findViewById<Button>(R.id.btnSaveUrl).setOnClickListener {
            val url = etBackendUrl.text.toString().trim()
            VoxGuardPrefs.setBackendUrl(this, url)
            Toast.makeText(this, "Saved backend URL: $url", Toast.LENGTH_SHORT).show()
        }

        findViewById<Button>(R.id.btnTestOverlay).setOnClickListener {
            VoxGuardPrefs.setBackendUrl(this, etBackendUrl.text.toString().trim())
            if (!Settings.canDrawOverlays(this)) {
                Toast.makeText(this, "Grant Overlay permission first (Step 1).", Toast.LENGTH_LONG).show()
                return@setOnClickListener
            }
            val intent = Intent(this, OverlayService::class.java).apply {
                action = OverlayService.ACTION_TEST_PREVIEW
                putExtra(OverlayService.EXTRA_CALLER_NUMBER, "+91 99204 51098 (Test)")
                putExtra(OverlayService.EXTRA_PREVIEW_MODE, true)
            }
            ContextCompat.startForegroundService(this, intent)
        }

        findViewById<Button>(R.id.btnStopOverlay).setOnClickListener {
            stopService(Intent(this, OverlayService::class.java))
        }
    }

    override fun onResume() {
        super.onResume()
        updateStatuses()
    }

    private fun requestCallScreeningRole() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val roleManager = getSystemService(RoleManager::class.java)
            if (roleManager.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING) &&
                !roleManager.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)
            ) {
                roleLauncher.launch(roleManager.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING))
            }
        }
    }

    private fun updateStatuses() {
        val overlayOk = Settings.canDrawOverlays(this)
        tvOverlayStatus.text = if (overlayOk) "GRANTED" else "REQUIRED"
        tvOverlayStatus.setTextColor(
            ContextCompat.getColor(this, if (overlayOk) R.color.vg_green_text else R.color.vg_amber_text)
        )

        val micOk = hasPerm(Manifest.permission.RECORD_AUDIO)
        val contactsOk = hasPerm(Manifest.permission.READ_CONTACTS)
        val phoneOk = hasPerm(Manifest.permission.READ_PHONE_STATE)
        val roleOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getSystemService(RoleManager::class.java).isRoleHeld(RoleManager.ROLE_CALL_SCREENING)
        } else {
            true
        }

        val allOk = micOk && contactsOk && phoneOk && roleOk
        tvRuntimeStatus.text = if (allOk) "READY" else "PENDING"
        tvRuntimeStatus.setTextColor(
            ContextCompat.getColor(this, if (allOk) R.color.vg_green_text else R.color.vg_amber_text)
        )

        tvLastCallEvent.text = "Last call: ${VoxGuardPrefs.getLastEvent(this)}"
    }

    private fun hasPerm(permission: String): Boolean {
        return ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED
    }
}
