package work.buildora.healthsync.update

import android.content.Context
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import work.buildora.healthsync.BuildConfig
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

/**
 * Finds the newest published `companion-v*` GitHub Release and compares it
 * with the installed [BuildConfig.VERSION_NAME].
 *
 * Pure parsing helpers ([parseSemver], [isNewer], [parseReleasesJson]) are
 * unit-tested; [checkLatest] wraps network + a 24h throttle so the launch
 * path stays cheap and rate-limit friendly (60 req/hr unauthenticated).
 */
object UpdateChecker {
    private const val RELEASES_URL =
        "https://api.github.com/repos/CVamsi27/portfolio/releases?per_page=10"
    private const val APK_ASSET_NAME = "nova-companion-android.apk"
    private const val PREFS = "nova_update"
    private const val KEY_LAST_CHECK_AT = "lastCheckAt"
    private val THROTTLE_MS = TimeUnit.HOURS.toMillis(24)

    data class CompanionRelease(
        val version: String,
        val apkUrl: String,
        val sizeBytes: Long,
    )

    /** "companion-v0.3.0" → [0, 3, 0]; null for anything else. */
    fun parseSemver(tag: String): List<Int>? {
        if (!tag.startsWith("companion-v")) return null
        return parseVersionName(tag.removePrefix("companion-v"))
    }

    /** "0.3.0" → [0, 3, 0]; null when not X.Y.Z. */
    fun parseVersionName(name: String): List<Int>? {
        val parts = name.split(".")
        if (parts.size != 3) return null
        val nums = parts.map { it.toIntOrNull() ?: return null }
        return nums
    }

    fun isNewer(remote: List<Int>, localVersion: String): Boolean {
        val local = parseVersionName(localVersion) ?: return false
        for (i in 0 until maxOf(remote.size, local.size)) {
            val r = remote.getOrElse(i) { 0 }
            val l = local.getOrElse(i) { 0 }
            if (r != l) return r > l
        }
        return false
    }

    fun arrayLength(array: JSONArray): Int = array.length()

    /**
     * Picks the newest non-draft `companion-v*` release newer than
     * [localVersion] that carries a `nova-companion-android.apk` asset.
     */
    fun parseReleasesJson(json: String, localVersion: String): CompanionRelease? {
        return try {
            val releases = JSONArray(json)
            var best: CompanionRelease? = null
            for (i in 0 until releases.length()) {
                val release = releases.optJSONObject(i) ?: continue
                if (release.optBoolean("draft") || release.optBoolean("prerelease")) continue
                val semver = parseSemver(release.optString("tag_name")) ?: continue
                if (!isNewer(semver, localVersion)) continue
                if (best != null && !isNewer(semver, best.version)) continue
                val assets = release.optJSONArray("assets") ?: continue
                for (a in 0 until assets.length()) {
                    val asset = assets.optJSONObject(a) ?: continue
                    if (asset.optString("name") != APK_ASSET_NAME) continue
                    val url = asset.optString("browser_download_url")
                    if (url.isBlank()) continue
                    best = CompanionRelease(
                        version = semver.joinToString("."),
                        apkUrl = url,
                        sizeBytes = asset.optLong("size", 0L),
                    )
                    break
                }
            }
            best
        } catch (_: JSONException) {
            null
        }
    }

    /**
     * Returns the newer release when one exists, or null when up to date.
     * Unless [force], at most one network call is made per 24h. Errors
     * propagate: a failed check must never look like "up to date".
     */
    suspend fun checkLatest(context: Context, force: Boolean = false): CompanionRelease? {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val now = System.currentTimeMillis()
        if (!force && now - prefs.getLong(KEY_LAST_CHECK_AT, 0L) < THROTTLE_MS) return null
        return try {
            val release = fetchLatest()
            prefs.edit().putLong(KEY_LAST_CHECK_AT, now).apply()
            release
        } catch (error: Exception) {
            // Remember the failed attempt so the next launch does not hammer
            // a blocked network; the caller decides how to surface the error.
            prefs.edit().putLong(KEY_LAST_CHECK_AT, now).apply()
            throw error
        }
    }

    private fun fetchLatest(): CompanionRelease? {
        val connection = URL(RELEASES_URL).openConnection() as HttpURLConnection
        return try {
            connection.connectTimeout = 10_000
            connection.readTimeout = 10_000
            connection.setRequestProperty("Accept", "application/vnd.github+json")
            connection.setRequestProperty("User-Agent", "nova-companion/${BuildConfig.VERSION_NAME}")
            if (connection.responseCode !in 200..299) {
                throw java.io.IOException(
                    "GitHub returned HTTP ${connection.responseCode} while checking for updates.",
                )
            }
            val body = connection.inputStream.bufferedReader().use { it.readText() }
            parseReleasesJson(body, BuildConfig.VERSION_NAME)
        } finally {
            connection.disconnect()
        }
    }
}
