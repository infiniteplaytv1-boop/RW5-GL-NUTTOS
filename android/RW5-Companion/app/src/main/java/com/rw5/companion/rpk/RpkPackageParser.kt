package com.rw5.companion.rpk

import org.json.JSONObject
import java.io.InputStream
import java.security.MessageDigest
import java.util.zip.ZipInputStream

data class RpkManifestInfo(
    val packageId: String,
    val name: String,
    val versionName: String,
    val versionCode: Int,
    val minApiLevel: Int,
    val permissions: List<String>,
    val sha256Hex: String,
    val sizeBytes: Long,
    val valid: Boolean,
    val error: String? = null
)

object RpkPackageParser {

    fun parseManifestJson(jsonText: String, sha256: String, sizeBytes: Long): RpkManifestInfo {
        return try {
            val obj = JSONObject(jsonText)
            val pkg = obj.optString("package", "").trim()
            val name = obj.optString("name", "").trim()
            if (pkg.isEmpty() || name.isEmpty()) {
                return RpkManifestInfo(
                    pkg, name, "0.0.0", 0, 1, emptyList(), sha256, sizeBytes,
                    valid = false, error = "manifest.json missing package or name"
                )
            }
            val perms = mutableListOf<String>()
            val permArr = obj.optJSONArray("permissions")
            if (permArr != null) {
                for (i in 0 until permArr.length()) {
                    val p = permArr.optJSONObject(i)?.optString("name", "") ?: ""
                    if (p.isNotEmpty()) perms.add(p)
                }
            }
            RpkManifestInfo(
                packageId = pkg,
                name = name,
                versionName = obj.optString("versionName", "1.0.0"),
                versionCode = obj.optInt("versionCode", 1),
                minApiLevel = obj.optInt("minAPILevel", 1),
                permissions = perms,
                sha256Hex = sha256,
                sizeBytes = sizeBytes,
                valid = true
            )
        } catch (ex: Exception) {
            RpkManifestInfo(
                "", "", "0.0.0", 0, 1, emptyList(), sha256, sizeBytes,
                valid = false, error = ex.message ?: "Invalid JSON"
            )
        }
    }

    fun inspectRpkStream(rawBytes: ByteArray): RpkManifestInfo {
        val digest = MessageDigest.getInstance("SHA-256").digest(rawBytes)
        val shaHex = digest.joinToString("") { "%02x".format(it) }
        var manifestText: String? = null

        ZipInputStream(rawBytes.inputStream()).use { zis ->
            var entry = zis.nextEntry
            while (entry != null) {
                if (entry.name.endsWith("manifest.json")) {
                    manifestText = zis.readBytes().toString(Charsets.UTF_8)
                    break
                }
                entry = zis.nextEntry
            }
        }

        val text = manifestText
            ?: return RpkManifestInfo(
                "", "", "0.0.0", 0, 1, emptyList(), shaHex, rawBytes.size.toLong(),
                valid = false, error = "No manifest.json found inside .rpk archive"
            )
        return parseManifestJson(text, shaHex, rawBytes.size.toLong())
    }

    fun readSafStream(stream: InputStream): ByteArray = stream.use { it.readBytes() }
}
