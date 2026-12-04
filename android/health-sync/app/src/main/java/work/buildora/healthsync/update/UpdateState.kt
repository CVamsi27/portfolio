package work.buildora.healthsync.update

import java.io.File

/**
 * Lifecycle of a NOVA companion self-update, driven by GitHub Releases.
 */
sealed interface UpdateState {
    /** No check performed yet this session. */
    data object Idle : UpdateState

    /** Querying GitHub Releases. */
    data object Checking : UpdateState

    /** Installed build is the newest companion release. */
    data object UpToDate : UpdateState

    /** A newer companion release exists. */
    data class Available(
        val version: String,
        val sizeBytes: Long,
        val downloadUrl: String,
    ) : UpdateState

    /** APK streaming to cache with percent [0,100]. */
    data class Downloading(
        val version: String,
        val percent: Int,
    ) : UpdateState

    /** APK fully downloaded and ready for the system installer. */
    data class Ready(
        val file: File,
        val version: String,
    ) : UpdateState

    /** Check or download failed; message is user-presentable. */
    data class Failed(val message: String) : UpdateState
}
