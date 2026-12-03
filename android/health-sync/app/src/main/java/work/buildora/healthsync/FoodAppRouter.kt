package work.buildora.healthsync

import android.content.Context
import android.content.Intent
import android.net.Uri

data class InstalledFoodApp(
    val label: String,
    val packageName: String,
)

object FoodAppRouter {
    val knownFoodApps =
        listOf(
            "MacroFactor" to "com.sbs.diet",
            "MyFitnessPal" to "com.myfitnesspal.android",
            "Cronometer" to "com.cronometer.android.gold",
            "HealthifyMe" to "com.healthifyme.basic",
            "Lose It!" to "com.fitnow.loseit",
            "YAZIO" to "com.yazio.android",
            "FatSecret" to "com.fatsecret.android",
            "Samsung Health" to "com.sec.android.app.shealth",
            "Fitbit" to "com.fitbit.FitbitMobile",
            "Google Fit" to "com.google.android.apps.fitness",
        )

    fun discoverInstalledFoodApps(context: Context): List<InstalledFoodApp> {
        val pm = context.packageManager
        return knownFoodApps.mapNotNull { (label, pkg) ->
            if (pm.getLaunchIntentForPackage(pkg) != null) InstalledFoodApp(label, pkg)
            else null
        }
    }

    fun launchFoodLoggerIntent(context: Context): Intent {
        val store = WidgetStateStore(context)
        val pm = context.packageManager
        val preferred = store.preferredFoodAppPackage
        if (preferred != null) {
            pm.getLaunchIntentForPackage(preferred)?.let {
                return it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        }
        for ((_, pkg) in knownFoodApps) {
            pm.getLaunchIntentForPackage(pkg)?.let {
                return it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        }
        return Intent(context, MainActivity::class.java)
            .putExtra(MainActivity.EXTRA_TAB, MainActivity.TAB_HEALTH)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }

    fun safeHttpsIntent(url: String): Intent {
        val uri = Uri.parse(url)
        val safeUri =
            if (uri.scheme.equals("https", ignoreCase = true)) uri
            else Uri.parse("https://personal.buildora.work/hub")
        return Intent(Intent.ACTION_VIEW, safeUri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
}
