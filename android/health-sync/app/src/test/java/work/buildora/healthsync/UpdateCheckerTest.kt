package work.buildora.healthsync

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import work.buildora.healthsync.update.UpdateChecker

class UpdateCheckerTest {
    @Test
    fun `parses companion tags into semver`() {
        assertEquals(listOf(0, 3, 0), UpdateChecker.parseSemver("companion-v0.3.0"))
        assertEquals(listOf(1, 12, 4), UpdateChecker.parseSemver("companion-v1.12.4"))
    }

    @Test
    fun `rejects non-companion or malformed tags`() {
        assertNull(UpdateChecker.parseSemver("v0.3.0"))
        assertNull(UpdateChecker.parseSemver("companion-v0.3"))
        assertNull(UpdateChecker.parseSemver("companion-vabc"))
        assertNull(UpdateChecker.parseSemver("companion-v"))
    }

    @Test
    fun `detects newer remote versions`() {
        assertTrue(UpdateChecker.isNewer(listOf(0, 3, 0), "0.2.0"))
        assertTrue(UpdateChecker.isNewer(listOf(1, 0, 0), "0.9.9"))
        assertTrue(UpdateChecker.isNewer(listOf(0, 3, 1), "0.3.0"))
        assertFalse(UpdateChecker.isNewer(listOf(0, 2, 0), "0.2.0"))
        assertFalse(UpdateChecker.isNewer(listOf(0, 1, 9), "0.2.0"))
    }

    @Test
    fun `parses local version string for comparison`() {
        assertEquals(listOf(0, 3, 0), UpdateChecker.parseVersionName("0.3.0"))
        assertTrue(UpdateChecker.isNewer(listOf(0, 4, 0), UpdateChecker.parseVersionName("0.3.0")!!.joinToString(".")))
    }

    @Test
    fun `selects newest companion release with an apk asset`() {
        val json =
            """
            [
              {"tag_name":"v1.0.0","draft":false,"assets":[{"name":"readme.txt","browser_download_url":"https://x/readme.txt","size":10}]},
              {"tag_name":"companion-v0.2.0","draft":false,"assets":[{"name":"nova-companion-android.apk","browser_download_url":"https://x/nova-companion-android.apk","size":3234090}]},
              {"tag_name":"companion-v0.3.0","draft":false,"assets":[{"name":"nova-companion-android.apk","browser_download_url":"https://x/nova-companion-android.apk","size":4100000}]},
              {"tag_name":"companion-v0.4.0","draft":true,"assets":[{"name":"nova-companion-android.apk","browser_download_url":"https://x/draft.apk","size":9}]}
            ]
            """.trimIndent()
        val release = UpdateChecker.parseReleasesJson(json, "0.2.0")
        assertEquals("0.3.0", release?.version)
        assertEquals("https://x/nova-companion-android.apk", release?.apkUrl)
        assertEquals(4100000L, release?.sizeBytes)
    }

    @Test
    fun `returns null when only same-or-older companions exist`() {
        val json =
            """
            [
              {"tag_name":"companion-v0.2.0","draft":false,"assets":[{"name":"nova-companion-android.apk","browser_download_url":"https://x/a.apk","size":1}]}
            ]
            """.trimIndent()
        assertNull(UpdateChecker.parseReleasesJson(json, "0.2.0"))
    }

    @Test
    fun `handles malformed json defensively`() {
        assertNull(UpdateChecker.parseReleasesJson("not json", "0.2.0"))
        assertNull(UpdateChecker.parseReleasesJson("[]", "0.2.0"))
    }

    @Test
    fun `json array helper round trips`() {
        val arr = JSONArray("[1,2,3]")
        assertEquals(3, UpdateChecker.arrayLength(arr))
    }
}
