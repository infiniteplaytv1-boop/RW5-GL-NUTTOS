package com.rw5.companion

import com.rw5.companion.ble.BlePermissionHelper
import com.rw5.companion.ble.Rw5GattProtocol
import com.rw5.companion.rpk.RpkPackageParser
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class Rw5ProtocolUnitTest {

    @Test
    fun api24RequiresLocationForBleAndApi31UsesBluetoothScan() {
        val api24 = BlePermissionHelper.requiredPermissionsForSdk(24)
        assertTrue(api24.contains("android.permission.ACCESS_FINE_LOCATION"))
        val api31 = BlePermissionHelper.requiredPermissionsForSdk(31)
        assertTrue(api31.contains("android.permission.BLUETOOTH_SCAN"))
        assertTrue(api31.contains("android.permission.BLUETOOTH_CONNECT"))
    }

    @Test
    fun gattFrameRoundTripAndCrcRejection() {
        val raw = Rw5GattProtocol.encodeFrame(
            Rw5GattProtocol.Frame(
                seq = 5,
                cmd = Rw5GattProtocol.CMD_SET_BRIGHTNESS,
                payload = byteArrayOf(80)
            )
        )
        val decoded = Rw5GattProtocol.decodeFrame(raw)
        assertNotNull(decoded)
        assertEquals(5, decoded!!.seq)
        assertEquals(80, decoded.payload[0].toInt() and 0xFF)

        val corrupted = raw.copyOf()
        corrupted[corrupted.size - 1] = (corrupted[corrupted.size - 1].toInt() xor 0xFF).toByte()
        assertNull(Rw5GattProtocol.decodeFrame(corrupted))
    }

    @Test
    fun chunkingSplitsLargePayloadsCleanly() {
        val data = ByteArray(500) { (it % 251).toByte() }
        val chunks = Rw5GattProtocol.chunkData(Rw5GattProtocol.CMD_RPK_CHUNK, data)
        assertEquals(3, chunks.size)
        val reassembled = chunks.flatMap {
            Rw5GattProtocol.decodeFrame(it)!!.payload.toList()
        }.toByteArray()
        assertArrayEquals(data, reassembled)
    }

    @Test
    fun rpkManifestValidationRejectsMissingFields() {
        val bad = RpkPackageParser.parseManifestJson("{\"name\":\"OnlyName\"}", "00", 10)
        assertFalse(bad.valid)
        val good = RpkPackageParser.parseManifestJson(
            "{\"package\":\"com.rw5.test\",\"name\":\"TestApp\",\"versionName\":\"1.0.0\"}",
            "abcd",
            42
        )
        assertTrue(good.valid)
        assertEquals("com.rw5.test", good.packageId)
    }
}
