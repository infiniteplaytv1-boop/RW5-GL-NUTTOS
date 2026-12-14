package com.rw5.companion.ble

import java.util.UUID
import java.util.zip.CRC32

object Rw5GattProtocol {
    val SERVICE_UUID: UUID = UUID.fromString("72570001-6e75-746f-7335-776174636830")
    val CHAR_CMD_UUID: UUID = UUID.fromString("72570002-6e75-746f-7335-776174636830")
    val CHAR_DATA_UUID: UUID = UUID.fromString("72570003-6e75-746f-7335-776174636830")
    val CHAR_NOTIFY_UUID: UUID = UUID.fromString("72570004-6e75-746f-7335-776174636830")

    const val MAGIC0: Byte = 0xAA.toByte()
    const val MAGIC1: Byte = 0x55.toByte()
    const val MAX_PAYLOAD = 240
    const val HEADER_SIZE = 10
    const val CRC_SIZE = 4

    const val CMD_PING: Byte = 0x01
    const val CMD_PAIR_AUTH: Byte = 0x02
    const val CMD_DEVICE_INFO: Byte = 0x03
    const val CMD_SET_BRIGHTNESS: Byte = 0x10
    const val CMD_SET_VIBRATION: Byte = 0x11
    const val CMD_SET_DND: Byte = 0x12
    const val CMD_SET_AOD: Byte = 0x13
    const val CMD_SET_BATTERY_SAVER: Byte = 0x14
    const val CMD_SYNC_TIME: Byte = 0x15
    const val CMD_SYNC_WEATHER: Byte = 0x16
    const val CMD_PUSH_NOTIFICATION: Byte = 0x17
    const val CMD_SET_VOLUME: Byte = 0x18
    const val CMD_ALARM_SYNC: Byte = 0x19
    const val CMD_GPS_SYNC: Byte = 0x1A
    const val CMD_ROUTE_PUSH: Byte = 0x1B
    const val CMD_SSH_EXEC: Byte = 0x1C
    const val CMD_RPK_BEGIN: Byte = 0x20
    const val CMD_RPK_CHUNK: Byte = 0x21
    const val CMD_RPK_COMMIT: Byte = 0x22
    const val CMD_RPK_UNINSTALL: Byte = 0x23
    const val CMD_WF_INSTALL: Byte = 0x30
    const val CMD_WF_SELECT: Byte = 0x31
    const val CMD_FW_VALIDATE: Byte = 0x40
    const val CMD_REBOOT: Byte = 0x50
    const val CMD_ACK: Byte = 0xFE.toByte()
    const val CMD_NACK: Byte = 0xFF.toByte()

    data class Frame(
        val seq: Int,
        val cmd: Byte,
        val flags: Int = 0,
        val chunkIndex: Int = 0,
        val chunkTotal: Int = 1,
        val payload: ByteArray = ByteArray(0)
    )

    fun crc32(bytes: ByteArray, length: Int = bytes.size): Long {
        val crc = CRC32()
        crc.update(bytes, 0, length)
        return crc.value
    }

    fun encodeFrame(frame: Frame): ByteArray {
        require(frame.payload.size <= MAX_PAYLOAD) { "Payload exceeds 240 bytes" }
        val total = HEADER_SIZE + frame.payload.size + CRC_SIZE
        val out = ByteArray(total)
        out[0] = MAGIC0
        out[1] = MAGIC1
        out[2] = (frame.seq and 0xFF).toByte()
        out[3] = frame.cmd
        out[4] = (frame.flags and 0xFF).toByte()
        out[5] = (frame.chunkIndex and 0xFF).toByte()
        out[6] = ((frame.chunkIndex ushr 8) and 0xFF).toByte()
        out[7] = (frame.chunkTotal and 0xFF).toByte()
        out[8] = ((frame.chunkTotal ushr 8) and 0xFF).toByte()
        out[9] = (frame.payload.size and 0xFF).toByte()
        System.arraycopy(frame.payload, 0, out, HEADER_SIZE, frame.payload.size)
        val crcVal = crc32(out, HEADER_SIZE + frame.payload.size)
        val cpos = HEADER_SIZE + frame.payload.size
        out[cpos] = (crcVal and 0xFF).toByte()
        out[cpos + 1] = ((crcVal ushr 8) and 0xFF).toByte()
        out[cpos + 2] = ((crcVal ushr 16) and 0xFF).toByte()
        out[cpos + 3] = ((crcVal ushr 24) and 0xFF).toByte()
        return out
    }

    fun decodeFrame(bytes: ByteArray): Frame? {
        if (bytes.size < HEADER_SIZE + CRC_SIZE) return null
        if (bytes[0] != MAGIC0 || bytes[1] != MAGIC1) return null
        val plen = bytes[9].toInt() and 0xFF
        if (plen > MAX_PAYLOAD || bytes.size < HEADER_SIZE + plen + CRC_SIZE) return null
        val expected = crc32(bytes, HEADER_SIZE + plen)
        val cpos = HEADER_SIZE + plen
        val got = (bytes[cpos].toLong() and 0xFF) or
            ((bytes[cpos + 1].toLong() and 0xFF) shl 8) or
            ((bytes[cpos + 2].toLong() and 0xFF) shl 16) or
            ((bytes[cpos + 3].toLong() and 0xFF) shl 24)
        if (expected != got) return null
        val payload = bytes.copyOfRange(HEADER_SIZE, HEADER_SIZE + plen)
        return Frame(
            seq = bytes[2].toInt() and 0xFF,
            cmd = bytes[3],
            flags = bytes[4].toInt() and 0xFF,
            chunkIndex = (bytes[5].toInt() and 0xFF) or ((bytes[6].toInt() and 0xFF) shl 8),
            chunkTotal = (bytes[7].toInt() and 0xFF) or ((bytes[8].toInt() and 0xFF) shl 8),
            payload = payload
        )
    }

    fun chunkData(cmd: Byte, data: ByteArray, startSeq: Int = 1): List<ByteArray> {
        val totalChunks = maxOf(1, (data.size + MAX_PAYLOAD - 1) / MAX_PAYLOAD)
        val packets = ArrayList<ByteArray>(totalChunks)
        for (idx in 0 until totalChunks) {
            val from = idx * MAX_PAYLOAD
            val to = minOf(data.size, from + MAX_PAYLOAD)
            val slice = if (from < to) data.copyOfRange(from, to) else ByteArray(0)
            packets.add(
                encodeFrame(
                    Frame(
                        seq = (startSeq + idx) and 0xFF,
                        cmd = cmd,
                        chunkIndex = idx,
                        chunkTotal = totalChunks,
                        payload = slice
                    )
                )
            )
        }
        return packets
    }
}
