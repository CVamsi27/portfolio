package work.buildora.healthsync.update

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import java.io.File

/**
 * Hands a downloaded companion APK to the Android system installer,
 * including the "install unknown apps" permission flow required of
 * sideloaded updaters on Android 8+.
 */
object ApkInstaller {
    private const val AUTHORITY_SUFFIX = ".updateprovider"

    fun canInstallUnknownApps(context: Context): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.O ||
            context.packageManager.canRequestPackageInstalls()

    fun unknownSourcesIntent(context: Context): Intent =
        Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:${context.packageName}"),
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    fun installIntent(context: Context, file: File): Intent {
        val uri: Uri = FileProvider.getUriForFile(
            context,
            context.packageName + AUTHORITY_SUFFIX,
            file,
        )
        return Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    /** Launches the installer, or the unknown-sources settings screen first. */
    fun launchInstall(context: Context, file: File) {
        if (!canInstallUnknownApps(context)) {
            context.startActivity(unknownSourcesIntent(context))
            return
        }
        context.startActivity(installIntent(context, file))
    }
}
