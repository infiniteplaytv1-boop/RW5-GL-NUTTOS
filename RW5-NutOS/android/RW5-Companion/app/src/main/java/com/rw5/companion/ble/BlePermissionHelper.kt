package com.rw5.companion.ble

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat

object BlePermissionHelper {

    fun requiredPermissionsForSdk(sdkInt: Int = Build.VERSION.SDK_INT): Array<String> {
        return if (sdkInt >= Build.VERSION_CODES.S) {
            arrayOf(
                Manifest.permission.BLUETOOTH_SCAN,
                Manifest.permission.BLUETOOTH_CONNECT
            )
        } else {
            arrayOf(
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            )
        }
    }

    fun hasAllPermissions(context: Context): Boolean {
        return requiredPermissionsForSdk().all { perm ->
            ContextCompat.checkSelfPermission(context, perm) == PackageManager.PERMISSION_GRANTED
        }
    }

    fun rationaleText(sdkInt: Int = Build.VERSION.SDK_INT): String {
        return if (sdkInt >= Build.VERSION_CODES.S) {
            "Android 12+ requires BLUETOOTH_SCAN (neverForLocation) and BLUETOOTH_CONNECT to discover and sync with RW5-NutOS."
        } else {
            "Android 7.0–11 (API 24–30) requires Fine Location access for BLE advertisement scanning. Location coordinates are never stored or transmitted."
        }
    }
}
