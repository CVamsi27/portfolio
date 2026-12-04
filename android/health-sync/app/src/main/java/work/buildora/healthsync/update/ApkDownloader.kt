package work.buildora.healthsync.update

import android.content.Context
import work.buildora.healthsync.BuildConfig
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Streams a GitHub release APK into `cacheDir/update/` with percent progress.
 * Writes to a `.part` file first so a killed download never leaves a broken
 * installable artifact behind.
 */
class ApkDownloader(private val context: Context) {
    suspend fun download(
        url: String,
        version: String,
        onProgress: (Int) -> Unit,
    ): File {
        val dir = File(context.cacheDir, "update").apply { mkdirs() }
        val target = File(dir, "nova-companion-$version.apk")
        val partial = File(dir, "nova-companion-$version.apk.part")

        val connection = URL(url).openConnection() as HttpURLConnection
        try {
            connection.connectTimeout = 15_000
            connection.readTimeout = 30_000
            connection.instanceFollowRedirects = true
            connection.setRequestProperty("User-Agent", "nova-companion/${BuildConfig.VERSION_NAME}")
            if (connection.responseCode !in 200..299) {
                throw IllegalStateException("Download failed (HTTP ${connection.responseCode}).")
            }
            val total = connection.contentLengthLong.let { if (it > 0) it else -1L }
            connection.inputStream.use { input ->
                partial.outputStream().use { output ->
                    val buffer = ByteArray(64 * 1024)
                    var read: Int
                    var written = 0L
                    var lastPercent = -1
                    while (input.read(buffer).also { read = it } != -1) {
                        output.write(buffer, 0, read)
                        written += read
                        if (total > 0) {
                            val percent = ((written * 100) / total).toInt().coerceIn(0, 100)
                            if (percent != lastPercent) {
                                lastPercent = percent
                                onProgress(percent)
                            }
                        }
                    }
                    output.flush()
                }
            }
            if (!partial.renameTo(target)) {
                partial.copyTo(target, overwrite = true)
                partial.delete()
            }
        } catch (error: Exception) {
            partial.delete()
            throw error
        } finally {
            connection.disconnect()
        }
        return target
    }

    companion object {
        /** Clears staged/partial APKs, e.g. after a successful install. */
        fun clearStaged(context: Context) {
            File(context.cacheDir, "update").listFiles()?.forEach { it.delete() }
        }
    }
}
