package com.rw5.companion.ble

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.content.Context
import android.os.Build
import java.util.concurrent.atomic.AtomicInteger

class Rw5BleManager(private val context: Context) {

    enum class ConnectionMode { DISCONNECTED, SIMULATED, BLE_GATT }

    var mode: ConnectionMode = ConnectionMode.DISCONNECTED
        private set

    private var gatt: BluetoothGatt? = null
    private val seqCounter = AtomicInteger(1)
    private val logs = mutableListOf<String>()

    fun appendLog(msg: String) {
        logs.add(msg)
        if (logs.size > 200) logs.removeAt(0)
    }

    fun getLogs(): List<String> = logs.toList()

    fun connectSimulator() {
        mode = ConnectionMode.SIMULATED
        appendLog("Connected to RW5-NutOS Host Simulator transport")
    }

    @SuppressLint("MissingPermission")
    fun startBleScan(onDeviceFound: (BluetoothDevice, Int) -> Unit, onError: (String) -> Unit) {
        if (!BlePermissionHelper.hasAllPermissions(context)) {
            onError(BlePermissionHelper.rationaleText())
            return
        }
        val mgr = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        val adapter: BluetoothAdapter? = mgr?.adapter
        if (adapter == null || !adapter.isEnabled) {
            onError("Bluetooth adapter unavailable or disabled")
            return
        }
        val scanner = adapter.bluetoothLeScanner
        if (scanner == null) {
            onError("BLE scanner unavailable on this device")
            return
        }
        scanner.startScan(object : ScanCallback() {
            override fun onScanResult(callbackType: Int, result: ScanResult) {
                val dev = result.device ?: return
                val name = dev.name ?: ""
                if (name.contains("RW5", ignoreCase = true) || name.contains("Redmi Watch 5", ignoreCase = true)) {
                    onDeviceFound(dev, result.rssi)
                }
            }

            override fun onScanFailed(errorCode: Int) {
                onError("BLE scan failed with code $errorCode")
            }
        })
        appendLog("Started BLE LE scan (SDK ${Build.VERSION.SDK_INT})")
    }

    @SuppressLint("MissingPermission")
    fun connectDevice(device: BluetoothDevice, onStateChanged: (Boolean) -> Unit) {
        if (!BlePermissionHelper.hasAllPermissions(context)) {
            onStateChanged(false)
            return
        }
        gatt = device.connectGatt(context, false, object : BluetoothGattCallback() {
            override fun onConnectionStateChange(g: BluetoothGatt, status: Int, newState: Int) {
                if (newState == BluetoothProfile.STATE_CONNECTED) {
                    mode = ConnectionMode.BLE_GATT
                    appendLog("GATT connected (${device.address}), discovering services...")
                    g.discoverServices()
                    onStateChanged(true)
                } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                    mode = ConnectionMode.DISCONNECTED
                    appendLog("GATT disconnected (status=$status)")
                    onStateChanged(false)
                }
            }
        })
    }

    @SuppressLint("MissingPermission")
    fun sendCommand(cmd: Byte, payload: ByteArray = ByteArray(0)): Boolean {
        val frame = Rw5GattProtocol.encodeFrame(
            Rw5GattProtocol.Frame(
                seq = seqCounter.getAndIncrement() and 0xFF,
                cmd = cmd,
                payload = payload
            )
        )
        if (mode == ConnectionMode.SIMULATED) {
            appendLog("SIM TX cmd=0x%02x len=${frame.size}".format(cmd))
            return true
        }
        val g = gatt ?: return false
        val svc = g.getService(Rw5GattProtocol.SERVICE_UUID) ?: return false
        val ch: BluetoothGattCharacteristic = svc.getCharacteristic(Rw5GattProtocol.CHAR_CMD_UUID) ?: return false
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            g.writeCharacteristic(ch, frame, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT) ==
                android.bluetooth.BluetoothStatusCodes.SUCCESS
        } else {
            @Suppress("DEPRECATION")
            ch.value = frame
            @Suppress("DEPRECATION")
            g.writeCharacteristic(ch)
        }
    }

    @SuppressLint("MissingPermission")
    fun disconnect() {
        gatt?.disconnect()
        gatt?.close()
        gatt = null
        mode = ConnectionMode.DISCONNECTED
    }
}
