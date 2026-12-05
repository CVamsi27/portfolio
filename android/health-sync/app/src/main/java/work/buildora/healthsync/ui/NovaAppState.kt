package work.buildora.healthsync.ui

import android.app.AlarmManager
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.lifecycleScope
import java.io.File
import java.time.Instant
import java.time.ZoneId
import java.util.UUID
import kotlin.math.max
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import work.buildora.healthsync.ActionLink
import work.buildora.healthsync.BuildConfig
import work.buildora.healthsync.CustomTimetableTemplate
import work.buildora.healthsync.DeviceSecrets
import work.buildora.healthsync.FoodAppRouter
import work.buildora.healthsync.MealSlot
import work.buildora.healthsync.MotivationEngine
import work.buildora.healthsync.NovaApi
import work.buildora.healthsync.NovaDashboardModel
import work.buildora.healthsync.NovaSyncCoordinator
import work.buildora.healthsync.PrivacyActivity
import work.buildora.healthsync.HealthReader
import work.buildora.healthsync.InstalledFoodApp
import work.buildora.healthsync.WidgetStateStore
import work.buildora.healthsync.secretDigest
import work.buildora.healthsync.reminders.NotificationHelper
import work.buildora.healthsync.reminders.ReminderScheduler
import work.buildora.healthsync.update.ApkDownloader
import work.buildora.healthsync.update.ApkInstaller
import work.buildora.healthsync.update.UpdateChecker
import work.buildora.healthsync.update.UpdateState
import work.buildora.healthsync.widget.NovaCommandWidgetProvider
import work.buildora.healthsync.widget.NovaHealthWidgetProvider
import work.buildora.healthsync.widget.NovaMotivationWidgetProvider
import work.buildora.healthsync.widget.NovaTimetableWidgetProvider
import work.buildora.healthsync.widget.WidgetUpdater

/** Validated draft for the recurring-timetable block editor dialog. */
data class BlockDraft(
    val title: String,
    val subtitle: String,
    val startLocal: String,
    val durationMinutesRaw: Int,
    val days: List<Int>,
    val kind: String,
    val linkLabel: String,
    val linkUrl: String,
) {
    /** Returns an error string (verbatim legacy wording) or null when valid. */
    fun validate(): String? {
        if (title.isBlank()) return "Enter a title, valid HH:MM start time, and at least one day."
        if (!Regex("^([01]\\d|2[0-3]):[0-5]\\d$").matches(startLocal.trim())) {
            return "Enter a title, valid HH:MM start time, and at least one day."
        }
        if (days.isEmpty()) return "Enter a title, valid HH:MM start time, and at least one day."
        val validUrl =
            linkUrl.isBlank() ||
                linkUrl.startsWith("https://") ||
                (linkUrl.startsWith("/") && !linkUrl.startsWith("//"))
        if (!validUrl) return "Action link must start with https:// or /."
        return null
    }

    fun clampedDuration(): Int {
        val parts = startLocal.trim().split(":")
        val startMins = parts[0].toInt() * 60 + parts[1].toInt()
        val maxDur = max(5, 1440 - startMins)
        return durationMinutesRaw.coerceIn(5, maxDur.coerceAtMost(720))
    }
}

/**
 * Single source of truth for the Compose NOVA app. Every behavior, mutation,
 * and status string is preserved verbatim from the legacy imperative
 * MainActivity; screens only render this state.
 */
class NovaAppState(
    private val activity: android.content.Context,
    val secrets: DeviceSecrets,
    val store: WidgetStateStore,
    private val launchHealthPermissions: (Set<String>) -> Unit,
    private val launchNotificationPermission: () -> Unit,
) {
    private val scope get() = (activity as LifecycleOwner).lifecycleScope
    private val syncPrefs get() = activity.getSharedPreferences("sync", android.content.Context.MODE_PRIVATE)

    var activeTab by mutableIntStateOf(0)
        private set
    var busy by mutableStateOf(false)
        private set
    var statusMessage by mutableStateOf<String?>(null)
    var grantedPermissions by mutableStateOf<Set<String>>(emptySet())
        private set
    var model by mutableStateOf<NovaDashboardModel?>(null)
        private set
    var updateState by mutableStateOf<UpdateState>(UpdateState.Idle)
        private set
    var pairingNotice by mutableStateOf<String?>(null)
        private set
    var showMotivationDialog by mutableStateOf(false)

    val appVersion: String get() = BuildConfig.VERSION_NAME

    init {
        pairingNotice = syncPrefs.getString(
            "pairingNotice",
            if (store.isPairedCached) "Connected to your NOVA account." else "Not paired yet.",
        )
        statusMessage = store.lastHealthSyncNote
            ?: "Last sync: ${syncPrefs.getString("lastSync", "Local mode — pair in Setup")}"
        refreshModel()
    }

    // ------------------------------------------------------------------ shell

    fun setTab(tab: Int) {
        activeTab = tab.coerceIn(0, 4)
        refreshModel()
    }

    fun refreshModel() {
        model = store.loadResolvedModel(System.currentTimeMillis(), ZoneId.systemDefault())
    }

    /** Legacy bootstrapRefresh() — permissions, snapshot, widgets, reminders. */
    fun bootstrap() {
        scope.launch {
            val reader = HealthReader(activity)
            grantedPermissions = reader.getGrantedPermissions()
            if (grantedPermissions.isNotEmpty()) {
                runCatching { reader.readTodaySummary() }
                    .onSuccess { snap ->
                        if (!snap.backgroundBlocked) store.saveTodayHealthSnapshot(snap)
                    }
            }
            WidgetUpdater.updateAll(activity)
            ReminderScheduler.scheduleAll(activity)
            refreshModel()
        }
    }

    private fun runOperation(block: suspend () -> Unit) {
        if (busy) return
        busy = true
        statusMessage = "Working…"
        scope.launch {
            try {
                block()
            } catch (error: Exception) {
                statusMessage = error.message
                    ?: "Operation failed. Check network and permissions, then retry."
            } finally {
                busy = false
                grantedPermissions = HealthReader(activity).getGrantedPermissions()
                refreshModel()
            }
        }
    }

    // ------------------------------------------------------- permission flows

    fun canRequestHealthPermissions(): Boolean =
        androidx.health.connect.client.HealthConnectClient.getSdkStatus(activity) ==
            androidx.health.connect.client.HealthConnectClient.SDK_AVAILABLE

    fun requestHealthPermissions() {
        val bgSupported = HealthReader.isBackgroundReadAvailable(activity)
        val perms =
            if (bgSupported) HealthReader.permissions + HealthReader.backgroundReadPermission
            else HealthReader.permissions
        launchHealthPermissions(perms)
    }

    fun onHealthPermissionsResult(granted: Set<String>) {
        grantedPermissions = granted
        statusMessage =
            if (granted.containsAll(HealthReader.corePermissions)) {
                "Health Connect granted (${granted.size} permissions). Refreshing vitals…"
            } else {
                "Core Health Connect permissions (weight, steps, sleep) are recommended."
            }
        runOperation {
            NovaSyncCoordinator.refreshAll(activity, uploadFullHealth = false)
        }
    }

    fun requestNotificationPermission() = launchNotificationPermission()

    fun onNotificationPermissionResult(ok: Boolean) {
        statusMessage =
            if (ok) "Notifications enabled for 2pm/6pm/9pm meals & timetable alerts."
            else "Notifications denied. Enable in Android Settings to receive meal alerts."
        refreshModel()
    }

    fun notificationPermissionGranted(): Boolean = NotificationHelper.hasNotificationPermission(activity)

    fun exactAlarmsGranted(): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
            activity.getSystemService(AlarmManager::class.java)?.canScheduleExactAlarms() == true

    fun backgroundReadSupported(): Boolean = HealthReader.isBackgroundReadAvailable(activity)

    fun requestExactAlarms() {
        runCatching {
            activity.startActivity(
                Intent(
                    Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                    Uri.parse("package:${activity.packageName}"),
                ),
            )
        }
    }

    fun openHealthConnectPlayStore() {
        statusMessage = "Install or update Health Connect, then return here."
        activity.startActivity(
            Intent(
                Intent.ACTION_VIEW,
                Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata"),
            ),
        )
    }

    // ------------------------------------------------------------- sync/pair

    fun syncAll() {
        runOperation {
            val res = NovaSyncCoordinator.refreshAll(activity, uploadFullHealth = store.isPairedCached)
            statusMessage = when {
                res.error != null -> res.error
                res.nutritionSkippedNote != null -> res.nutritionSkippedNote
                res.healthRecordsUploaded > 0 ->
                    "Synced ${res.healthRecordsUploaded} health records & refreshed widgets."
                res.widgetRefreshed -> "Synced with NOVA cloud & updated all widgets."
                else -> "Refreshed local Health Connect & updated all widgets."
            }
        }
    }

    fun pairWithNova() {
        runOperation {
            val response =
                NovaApi(secrets)
                    .call(
                        "pair",
                        JSONObject()
                            .put("deviceId", secrets.deviceId)
                            .put("label", "${Build.MANUFACTURER} ${Build.MODEL}")
                            .put("secretDigest", secretDigest(secrets.secret())),
                        false,
                    )
            val notice =
                "Pairing code: ${response.getString("pairingCode")}\n" +
                    "Expires: ${response.getString("expiresAt")}\n" +
                    "Enter this code in personal.buildora.work Health → Connections."
            syncPrefs.edit().putString("pairingNotice", notice).apply()
            pairingNotice = notice
            statusMessage = "Waiting for website approval."
        }
    }

    fun checkConnection() {
        runOperation {
            val response = NovaApi(secrets).call("status")
            val paired = response.optBoolean("paired")
            store.isPairedCached = paired
            val rawLastSync =
                response.optString("lastSyncAt").takeUnless {
                    response.isNull("lastSyncAt") || it.isBlank() || it == "null"
                }
            val lastSync =
                rawLastSync?.let {
                    runCatching {
                        java.time.format.DateTimeFormatter.ofLocalizedDateTime(
                            java.time.format.FormatStyle.MEDIUM,
                        )
                            .withZone(ZoneId.systemDefault())
                            .format(Instant.parse(it))
                    }.getOrDefault(it)
                } ?: "Not synced yet"
            statusMessage =
                if (paired) "Paired. Last sync: $lastSync"
                else "Not paired. Enter and approve the pairing code on the website."
        }
    }

    fun syncNow() {
        runOperation {
            val res = NovaSyncCoordinator.refreshAll(activity, uploadFullHealth = true)
            if (res.error != null) throw IllegalStateException(res.error)
            statusMessage = res.nutritionSkippedNote
                ?: "Synced ${res.healthRecordsUploaded} records & refreshed widgets."
            pairingNotice = "Connected to your NOVA account."
            syncPrefs.edit().putString("pairingNotice", "Connected to your NOVA account.").apply()
        }
    }

    fun resetPairing() {
        secrets.reset()
        syncPrefs.edit().clear().apply()
        store.isPairedCached = false
        pairingNotice = ""
        statusMessage = "Local pairing removed. Pair again to sync."
        refreshModel()
    }

    fun openConnectionsPage() {
        activity.startActivity(
            FoodAppRouter.safeHttpsIntent("https://personal.buildora.work/health?view=connections"),
        )
    }

    fun openPrivacy() {
        activity.startActivity(Intent(activity, PrivacyActivity::class.java))
    }

    // ------------------------------------------------------------ quick ops

    fun incrementGoal(delta: Int) {
        val date = model?.date ?: return
        store.incrementLocalGoalMetric(date, delta)
        WidgetUpdater.updateAll(activity)
        refreshModel()
        if (store.isPairedCached) {
            scope.launch {
                runCatching {
                    NovaApi(secrets).postWidgetAction(
                        JSONObject()
                            .put("action", "increment_goal_metric")
                            .put("date", date)
                            .put("delta", delta),
                    )
                }.onSuccess {
                    NovaSyncCoordinator.refreshAll(activity, uploadFullHealth = false)
                    refreshModel()
                }
            }
        }
    }

    fun nextQuote() {
        store.quoteOffset += 1
        WidgetUpdater.updateAll(activity)
        refreshModel()
    }

    fun dismissMeal(slot: MealSlot) {
        val date = model?.date ?: return
        store.dismissMealForDate(date, slot)
        WidgetUpdater.updateAll(activity)
        refreshModel()
    }

    fun requestAddMotivation() {
        showMotivationDialog = true
    }

    fun addMotivation(text: String) {
        if (text.isBlank()) return
        store.addCustomMotivationQuote(text)
        WidgetUpdater.updateAll(activity)
        refreshModel()
        if (store.isPairedCached) {
            scope.launch {
                runCatching {
                    NovaApi(secrets).postWidgetAction(
                        JSONObject()
                            .put("action", "add_motivation")
                            .put("text", text),
                    )
                }
            }
        }
    }

    fun streakLabel(): String =
        model?.let { MotivationEngine.formatStreakLabel(it.streakDays) } ?: ""

    // ------------------------------------------------------------- settings

    fun saveHealthSettings(
        budget: Int?,
        steps: Int?,
        includeBurn: Boolean,
        lunch: String?,
        snack: String?,
        dinner: String?,
    ) {
        budget?.let { store.calorieBudget = it }
        steps?.let { store.stepGoal = it }
        store.includeActiveBurnInBudget = includeBurn
        val timeRegex = Regex("^([01]\\d|2[0-3]):[0-5]\\d$")
        lunch?.trim()?.takeIf { timeRegex.matches(it) }?.let { store.lunchTime = it }
        snack?.trim()?.takeIf { timeRegex.matches(it) }?.let { store.snackTime = it }
        dinner?.trim()?.takeIf { timeRegex.matches(it) }?.let { store.dinnerTime = it }
        ReminderScheduler.scheduleAll(activity)
        WidgetUpdater.updateAll(activity)
        statusMessage = "Saved calorie budget, meal times & refreshed widgets."
        refreshModel()
    }

    fun toggleMealReminders(enabled: Boolean) {
        store.mealRemindersEnabled = enabled
        ReminderScheduler.scheduleAll(activity)
    }

    fun toggleTimetableAlerts(enabled: Boolean) {
        store.timetableAlertsEnabled = enabled
        ReminderScheduler.scheduleAll(activity)
    }

    fun toggleMotivationReminders(enabled: Boolean) {
        store.motivationRemindersEnabled = enabled
        ReminderScheduler.scheduleAll(activity)
    }

    fun testMealNotification() {
        val m = store.loadResolvedModel(System.currentTimeMillis(), ZoneId.systemDefault())
        NotificationHelper.showMealReminder(
            context = activity,
            slot = MealSlot.LUNCH,
            mealLabel = "Lunch",
            consumedKcal = m.calorieBudgetState.consumedKcal,
            budgetKcal = m.calorieBudgetState.effectiveBudgetKcal,
            remainingKcal = m.calorieBudgetState.remainingKcal,
        )
        statusMessage = "Sent test 2pm Lunch notification."
    }

    fun testTimetableNotification() {
        val m = store.loadResolvedModel(System.currentTimeMillis(), ZoneId.systemDefault())
        val block =
            m.timetableState.activeBlock
                ?: m.timetableState.nextBlock
                ?: m.timetableState.allBlocks.firstOrNull()
        if (block != null) {
            NotificationHelper.showTimetableTransition(activity, block)
            statusMessage = "Sent test notification for \"${block.title}\"."
        } else {
            statusMessage = "Add a timetable block first to test block alerts."
        }
    }

    // ----------------------------------------------------------- timetable

    fun customTemplates(): List<CustomTimetableTemplate> =
        store.getCustomTimetableTemplates().filter { !it.deleted }

    fun saveTimetableBlock(existing: CustomTimetableTemplate?, draft: BlockDraft) {
        val error = draft.validate()
        if (error != null) {
            statusMessage = error
            return
        }
        val links =
            if (draft.linkUrl.isNotBlank()) {
                listOf(ActionLink(draft.linkLabel.ifBlank { "Open" }, draft.linkUrl.trim()))
            } else {
                emptyList()
            }
        val tpl = CustomTimetableTemplate(
            id = existing?.id ?: "blk_${UUID.randomUUID().toString().take(8)}",
            title = draft.title.trim(),
            subtitle = draft.subtitle.trim(),
            startLocal = draft.startLocal.trim(),
            durationMinutes = draft.clampedDuration(),
            days = draft.days.sorted(),
            kind = draft.kind,
            links = links,
            enabled = true,
            updatedAt = System.currentTimeMillis(),
            deleted = false,
        )
        store.saveCustomTimetableTemplate(tpl)
        WidgetUpdater.updateAll(activity)
        ReminderScheduler.scheduleAll(activity)
        refreshModel()
        statusMessage = "Saved timetable block \"${tpl.title}\"."

        if (store.isPairedCached) {
            scope.launch {
                runCatching { NovaApi(secrets).saveTimetableBlock(store.templateToJson(tpl)) }
                    .onSuccess {
                        NovaSyncCoordinator.refreshAll(activity, uploadFullHealth = false)
                        refreshModel()
                    }
            }
        }
    }

    fun deleteTimetableBlock(tpl: CustomTimetableTemplate) {
        store.deleteCustomTimetableTemplate(tpl.id)
        WidgetUpdater.updateAll(activity)
        ReminderScheduler.scheduleAll(activity)
        refreshModel()
        if (store.isPairedCached) {
            scope.launch {
                runCatching { NovaApi(secrets).deleteTimetableBlock(tpl.id) }
                    .onSuccess {
                        NovaSyncCoordinator.refreshAll(activity, uploadFullHealth = false)
                        refreshModel()
                    }
            }
        }
    }

    // ---------------------------------------------------------- quick links

    fun customQuickLinkUrls(): Set<String> = store.getCustomQuickLinks().map { it.url }.toSet()

    fun addQuickLink(label: String, url: String): Boolean {
        val l = label.trim()
        val u = url.trim()
        if (l.isEmpty() || !u.startsWith("https://")) {
            statusMessage = "Enter a label and a valid https:// URL."
            return false
        }
        store.addCustomQuickLink(l, u)
        WidgetUpdater.updateAll(activity)
        refreshModel()
        return true
    }

    fun removeQuickLink(url: String) {
        store.removeCustomQuickLink(url)
        WidgetUpdater.updateAll(activity)
        refreshModel()
    }

    // ------------------------------------------------------------ widgets

    fun widgetCatalog(): List<Pair<String, Class<*>>> = listOf(
        "Command Center (4×4 All-in-One)" to NovaCommandWidgetProvider::class.java,
        "Live Timetable & Links (4×3)" to NovaTimetableWidgetProvider::class.java,
        "Health, Steps & Calorie Budget (4×2)" to NovaHealthWidgetProvider::class.java,
        "Goals, Streak & Motivation (4×2)" to NovaMotivationWidgetProvider::class.java,
    )

    fun pinWidget(providerClass: Class<*>, title: String) {
        val manager = AppWidgetManager.getInstance(activity)
        if (manager.isRequestPinAppWidgetSupported) {
            val component = ComponentName(activity, providerClass)
            val ok = manager.requestPinAppWidget(component, null, null)
            statusMessage =
                if (ok) "Confirm adding \"$title\" on your home screen."
                else "Long-press your home screen → Widgets → NOVA to place $title."
        } else {
            statusMessage =
                "Your launcher requires adding widgets manually: long-press home screen → Widgets → NOVA."
        }
    }

    // ---------------------------------------------------------- food apps

    suspend fun discoverFoodApps(): List<InstalledFoodApp> =
        withContext(Dispatchers.Default) {
            FoodAppRouter.discoverInstalledFoodApps(activity)
        }

    fun chooseFoodApp(app: InstalledFoodApp) {
        store.preferredFoodAppPackage = app.packageName
        statusMessage = "Food logger set to ${app.label}."
    }

    fun openFoodLogger() {
        activity.startActivity(FoodAppRouter.launchFoodLoggerIntent(activity))
    }

    fun openLink(url: String) {
        activity.startActivity(FoodAppRouter.safeHttpsIntent(url))
    }

    // --------------------------------------------------------- self-update

    /** Silent daily-throttled check on launch — only surfaces when an update exists. */
    fun autoCheckForUpdate() {
        scope.launch {
            val release = runCatching {
                UpdateChecker.checkLatest(activity, force = false)
            }.getOrNull() ?: return@launch
            updateState = UpdateState.Available(release.version, release.sizeBytes, release.apkUrl)
        }
    }

    /** Guaranteed fallback: view all companion releases in the browser. */
    fun openReleasesPage() {
        activity.startActivity(
            FoodAppRouter.safeHttpsIntent(
                "https://github.com/CVamsi27/portfolio/releases",
            ),
        )
    }

    /** Manual "Check for updates" tap. */
    fun checkForUpdate() {
        if (busy) return
        updateState = UpdateState.Checking
        scope.launch {
            try {
                val release = UpdateChecker.checkLatest(activity, force = true)
                updateState = if (release != null) {
                    UpdateState.Available(release.version, release.sizeBytes, release.apkUrl)
                } else {
                    UpdateState.UpToDate
                }
            } catch (error: Exception) {
                updateState = UpdateState.Failed(
                    error.message ?: "Could not reach GitHub Releases. Check your connection.",
                )
            }
        }
    }

    fun downloadAndStageUpdate() {
        val available = updateState as? UpdateState.Available ?: return
        updateState = UpdateState.Downloading(available.version, 0)
        scope.launch {
            try {
                val file = ApkDownloader(activity).download(
                    available.downloadUrl,
                    available.version,
                ) { percent ->
                    updateState = UpdateState.Downloading(available.version, percent)
                }
                updateState = UpdateState.Ready(file, available.version)
                statusMessage = "Update v${available.version} ready — tap Install now."
            } catch (error: Exception) {
                updateState = UpdateState.Failed(
                    error.message ?: "Download failed. Check your connection and retry.",
                )
            }
        }
    }

    fun installStagedUpdate() {
        val ready = updateState as? UpdateState.Ready ?: return
        if (!ApkInstaller.canInstallUnknownApps(activity)) {
            statusMessage = "Allow \"Install unknown apps\" for NOVA, then tap Install again."
            activity.startActivity(ApkInstaller.unknownSourcesIntent(activity))
            return
        }
        activity.startActivity(ApkInstaller.installIntent(activity, ready.file))
    }

    fun dismissUpdateError() {
        if (updateState is UpdateState.Failed) updateState = UpdateState.Idle
    }

    /** Debug/diagnostic helper for screens showing the staged file size. */
    fun stagedUpdateFile(): File? =
        (updateState as? UpdateState.Ready)?.file
}
