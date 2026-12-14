package com.rw5.companion.ui

import android.os.Build
import android.os.Bundle
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.fragment.app.Fragment
import com.google.android.material.bottomnavigation.BottomNavigationView
import com.rw5.companion.R
import com.rw5.companion.ble.BlePermissionHelper
import com.rw5.companion.ble.Rw5BleManager
import com.rw5.companion.rpk.RpkPackageParser

class MainActivity : AppCompatActivity() {

    lateinit var bleManager: Rw5BleManager
        private set

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val allGranted = results.values.all { it }
        if (allGranted) {
            Toast.makeText(this, "BLE permissions granted", Toast.LENGTH_SHORT).show()
        } else {
            AlertDialog.Builder(this)
                .setTitle("BLE Permission Required")
                .setMessage(BlePermissionHelper.rationaleText())
                .setPositiveButton("OK", null)
                .show()
        }
    }

    private val openRpkLauncher = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri == null) return@registerForActivityResult
        val bytes = contentResolver.openInputStream(uri)?.let { RpkPackageParser.readSafStream(it) }
            ?: return@registerForActivityResult
        val manifest = RpkPackageParser.inspectRpkStream(bytes)
        val summary = if (manifest.valid) {
            "${manifest.name} (${manifest.packageId}) v${manifest.versionName}\nSHA-256: ${manifest.sha256Hex.take(16)}..."
        } else {
            "Invalid RPK: ${manifest.error}"
        }
        AlertDialog.Builder(this)
            .setTitle("RPK Inspector")
            .setMessage(summary)
            .setPositiveButton("Close", null)
            .show()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        setTheme(R.style.Theme_RW5Companion)
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        bleManager = Rw5BleManager(applicationContext)
        bleManager.appendLog("RW5 Companion initialized on Android API ${Build.VERSION.SDK_INT}")

        val nav = findViewById<BottomNavigationView>(R.id.bottom_nav)
        nav.setOnItemSelectedListener { item ->
            when (item.itemId) {
                R.id.nav_dashboard -> openFragment(DashboardFragment())
                R.id.nav_apps -> openFragment(RpkManagerFragment())
                R.id.nav_maps -> openFragment(MoroccoMapsGpsFragment())
                R.id.nav_ssh -> openFragment(SshWatchFragment())
                R.id.nav_controls -> openFragment(WatchControlsFragment())
                else -> false
            }
        }

        if (savedInstanceState == null) {
            openFragment(DashboardFragment())
        }
    }

    fun requestBlePermissions() {
        permissionLauncher.launch(BlePermissionHelper.requiredPermissionsForSdk())
    }

    fun pickRpkFileViaSaf() {
        openRpkLauncher.launch(arrayOf("*/*"))
    }

    private fun openFragment(fragment: Fragment): Boolean {
        supportFragmentManager.beginTransaction()
            .replace(R.id.fragment_container, fragment)
            .commit()
        return true
    }
}
