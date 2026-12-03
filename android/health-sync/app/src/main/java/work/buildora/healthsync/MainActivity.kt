package work.buildora.healthsync

import android.Manifest
import android.app.AlarmManager
import android.app.AlertDialog
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.Switch
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import java.time.Instant
import java.time.ZoneId
import java.util.Locale
import java.util.UUID
import kotlin.math.max
import kotlinx.coroutines.launch
import org.json.JSONObject
import work.buildora.healthsync.reminders.NotificationHelper
import work.buildora.healthsync.reminders.ReminderScheduler
import work.buildora.healthsync.widget.NovaCommandWidgetProvider
import work.buildora.healthsync.widget.NovaHealthWidgetProvider
import work.buildora.healthsync.widget.NovaMotivationWidgetProvider
import work.buildora.healthsync.widget.NovaTimetableWidgetProvider
import work.buildora.healthsync.widget.WidgetUpdater

class MainActivity : ComponentActivity() {
    companion object {
        const val EXTRA_TAB = "nova_tab"
        const val TAB_TODAY = 0
        const val TAB_SCHEDULE = 1
        const val TAB_HEALTH = 2
        const val TAB_GOALS = 3
        const val TAB_SETUP = 4
    }

    private lateinit var secrets: DeviceSecrets
    private lateinit var store: WidgetStateStore
    private lateinit var statusBanner: TextView
    private lateinit var tabBar: LinearLayout
    private lateinit var bodyContainer: LinearLayout

    private val syncPrefs by lazy { getSharedPreferences("sync", MODE_PRIVATE) }
    private var activeTab = TAB_TODAY
    private var busy = false
    private var grantedPermissions: Set<String> = emptySet()

    private val permissionRequest =
        registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { granted ->
            grantedPermissions = granted
            statusBanner.text =
                if (granted.containsAll(HealthReader.corePermissions)) {
                    "Health Connect granted (${granted.size} permissions). Refreshing vitals…"
                } else {
                    "Core Health Connect permissions (weight, steps, sleep) are recommended."
                }
            runOperation {
                NovaSyncCoordinator.refreshAll(this@MainActivity, uploadFullHealth = false)
            }
        }

    private val notifPermissionRequest =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
            statusBanner.text =
                if (ok) "Notifications enabled for 2pm/6pm/9pm meals & timetable alerts."
                else "Notifications denied. Enable in Android Settings to receive meal alerts."
            renderCurrentTab()
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        secrets = DeviceSecrets(this)
        store = WidgetStateStore(this)
        activeTab = intent.getIntExtra(EXTRA_TAB, TAB_TODAY).coerceIn(TAB_TODAY, TAB_SETUP)

        NotificationHelper.ensureChannels(this)
        NovaRefreshWorker.schedulePeriodic(this)
        ReminderScheduler.scheduleAll(this)

        buildShellUi()
        renderCurrentTab()
        bootstrapRefresh()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val requestedTab = intent.getIntExtra(EXTRA_TAB, activeTab).coerceIn(TAB_TODAY, TAB_SETUP)
        if (requestedTab != activeTab) {
            activeTab = requestedTab
            renderCurrentTab()
        }
    }

    override fun onResume() {
        super.onResume()
        bootstrapRefresh()
    }

    private fun bootstrapRefresh() {
        lifecycleScope.launch {
            val reader = HealthReader(this@MainActivity)
            grantedPermissions = reader.getGrantedPermissions()
            if (grantedPermissions.isNotEmpty()) {
                runCatching { reader.readTodaySummary() }
                    .onSuccess { snap ->
                        if (!snap.backgroundBlocked) store.saveTodayHealthSnapshot(snap)
                    }
            }
            WidgetUpdater.updateAll(this@MainActivity)
            ReminderScheduler.scheduleAll(this@MainActivity)
            renderCurrentTab()
        }
    }

    private fun buildShellUi() {
        val root =
            LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setBackgroundColor(0xFF0B1215.toInt())
                setPadding(dp(16), dp(20), dp(16), dp(16))
            }

        val headerRow =
            LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
        val titleCol =
            LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            }
        titleCol.addView(
            TextView(this).apply {
                text = "NOVA"
                textSize = 24f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(0xFF14B8A6.toInt())
            }
        )
        titleCol.addView(
            TextView(this).apply {
                text = "Timetable · Health Connect · Goals & Boost"
                textSize = 12f
                setTextColor(0xFF94A3B8.toInt())
            }
        )
        headerRow.addView(titleCol)

        val syncTopBtn =
            pillButton("↻ Sync All", 0xFF14B8A6.toInt(), 0x2614B8A6) {
                runOperation {
                    val res = NovaSyncCoordinator.refreshAll(this@MainActivity, uploadFullHealth = store.isPairedCached)
                    statusBanner.text =
                        when {
                            res.error != null -> res.error
                            res.nutritionSkippedNote != null -> res.nutritionSkippedNote
                            res.healthRecordsUploaded > 0 -> "Synced ${res.healthRecordsUploaded} health records & refreshed widgets."
                            res.widgetRefreshed -> "Synced with NOVA cloud & updated all widgets."
                            else -> "Refreshed local Health Connect & updated all widgets."
                        }
                }
            }
        headerRow.addView(syncTopBtn)
        root.addView(headerRow)

        statusBanner =
            TextView(this).apply {
                text =
                    store.lastHealthSyncNote
                        ?: "Last sync: ${syncPrefs.getString("lastSync", "Local mode — pair in Setup")}"
                textSize = 12f
                setTextColor(0xFFCBD5E1.toInt())
                setPadding(dp(12), dp(8), dp(12), dp(8))
                background = roundedBox(0xFF132026.toInt(), 0xFF1D3038.toInt(), 12)
                layoutParams =
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply { topMargin = dp(10) }
            }
        root.addView(statusBanner)

        tabBar =
            LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
            }
        val tabScroll =
            HorizontalScrollView(this).apply {
                isHorizontalScrollBarEnabled = false
                addView(tabBar)
                layoutParams =
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply { topMargin = dp(12); bottomMargin = dp(8) }
            }
        root.addView(tabScroll)

        bodyContainer =
            LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
            }
        val bodyScroll =
            ScrollView(this).apply {
                addView(bodyContainer)
                layoutParams =
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        0,
                        1f,
                    )
            }
        root.addView(bodyScroll)

        setContentView(root)
    }

    private fun renderTabs() {
        tabBar.removeAllViews()
        val tabs =
            listOf(
                TAB_TODAY to "Today",
                TAB_SCHEDULE to "Schedule",
                TAB_HEALTH to "Health",
                TAB_GOALS to "Goals",
                TAB_SETUP to "Setup",
            )
        tabs.forEach { (id, label) ->
            val selected = id == activeTab
            val tv =
                TextView(this).apply {
                    text = label
                    textSize = 13f
                    typeface = Typeface.DEFAULT_BOLD
                    setTextColor(if (selected) 0xFF042F2E.toInt() else 0xFF94A3B8.toInt())
                    setPadding(dp(14), dp(8), dp(14), dp(8))
                    background =
                        roundedBox(
                            if (selected) 0xFF14B8A6.toInt() else 0xFF132026.toInt(),
                            if (selected) 0xFF14B8A6.toInt() else 0xFF1D3038.toInt(),
                            12,
                        )
                    layoutParams =
                        LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.WRAP_CONTENT,
                            LinearLayout.LayoutParams.WRAP_CONTENT,
                        ).apply { marginEnd = dp(8) }
                    setOnClickListener {
                        activeTab = id
                        renderCurrentTab()
                    }
                }
            tabBar.addView(tv)
        }
    }

    private fun renderCurrentTab() {
        renderTabs()
        bodyContainer.removeAllViews()
        val model = store.loadResolvedModel(System.currentTimeMillis(), ZoneId.systemDefault())
        when (activeTab) {
            TAB_TODAY -> renderTodayTab(model)
            TAB_SCHEDULE -> renderScheduleTab(model)
            TAB_HEALTH -> renderHealthTab(model)
            TAB_GOALS -> renderGoalsTab(model)
            TAB_SETUP -> renderSetupTab()
        }
    }

    private fun renderTodayTab(model: NovaDashboardModel) {
        // 1. Live Block Card
        val heroCard = card(active = true)
        val active = model.timetableState.activeBlock
        val hero = active ?: model.timetableState.nextBlock
        heroCard.addView(
            labelView(
                if (active != null) "NOW · ${model.timetableState.minutesRemaining}m left (${active.startLocal}–${active.endLocal})"
                else if (hero != null) "NEXT IN ${model.timetableState.minutesUntilNext}m (${hero.startLocal}–${hero.endLocal})"
                else "ALL BLOCKS COMPLETE",
                0xFF14B8A6.toInt(),
                12f,
                bold = true,
            )
        )
        heroCard.addView(
            labelView(
                hero?.title ?: "Today's timetable completed",
                0xFFF1F5F9.toInt(),
                18f,
                bold = true,
                topDp = 4,
            )
        )
        heroCard.addView(
            labelView(
                hero?.subtitle ?: "Protect rest & tomorrow's 07:00 start",
                0xFF94A3B8.toInt(),
                13f,
                topDp = 2,
            )
        )
        if (active != null) {
            heroCard.addView(
                ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
                    max = 100
                    progress = model.timetableState.progressPercent
                    layoutParams =
                        LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            dp(6),
                        ).apply { topMargin = dp(8) }
                }
            )
        }
        if (hero != null && hero.links.isNotEmpty()) {
            val linkRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            hero.links.take(3).forEach { link ->
                linkRow.addView(
                    pillButton("${link.label} ↗", 0xFF14B8A6.toInt(), 0x2614B8A6) {
                        startActivity(FoodAppRouter.safeHttpsIntent(link.url))
                    }.apply {
                        layoutParams =
                            LinearLayout.LayoutParams(
                                LinearLayout.LayoutParams.WRAP_CONTENT,
                                LinearLayout.LayoutParams.WRAP_CONTENT,
                            ).apply { marginEnd = dp(6) }
                    }
                )
            }
            heroCard.addView(
                HorizontalScrollView(this).apply {
                    isHorizontalScrollBarEnabled = false
                    addView(linkRow)
                    layoutParams =
                        LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            LinearLayout.LayoutParams.WRAP_CONTENT,
                        ).apply { topMargin = dp(10) }
                }
            )
        }
        bodyContainer.addView(heroCard)

        // 2. Health & Calorie Budget Summary Card
        val cal = model.calorieBudgetState
        val healthCard = card()
        healthCard.addView(labelView("HEALTH & CALORIE BUDGET", 0xFF10B981.toInt(), 11f, bold = true))
        healthCard.addView(
            labelView(
                "Steps: ${model.steps} / ${model.stepGoal}   ·   Food: ${cal.consumedKcal} / ${cal.effectiveBudgetKcal} kcal",
                0xFFF1F5F9.toInt(),
                14f,
                bold = true,
                topDp = 6,
            )
        )
        healthCard.addView(
            labelView(
                if (cal.isOverBudget) "Over calorie budget by ${-cal.remainingKcal} kcal"
                else "${cal.remainingKcal} kcal remaining today",
                if (cal.isOverBudget) 0xFFEF4444.toInt() else 0xFFF59E0B.toInt(),
                13f,
                topDp = 4,
            )
        )
        val mealSummary =
            cal.meals.joinToString("  ·  ") { meal ->
                val icon =
                    when (meal.status) {
                        MealCheckStatus.LOGGED -> "✓"
                        MealCheckStatus.DUE_NOW -> "!"
                        MealCheckStatus.DISMISSED -> "–"
                        MealCheckStatus.UPCOMING -> "○"
                    }
                "$icon ${meal.timeLabel} ${meal.label}"
            }
        healthCard.addView(labelView(mealSummary, 0xFF94A3B8.toInt(), 12f, topDp = 6))
        val mealBtnRow =
            LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                layoutParams =
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply { topMargin = dp(8) }
            }
        mealBtnRow.addView(
            pillButton("Open Food App", 0xFFF59E0B.toInt(), 0x2BF59E0B) {
                startActivity(FoodAppRouter.launchFoodLoggerIntent(this))
            }
        )
        mealBtnRow.addView(
            pillButton("Health Details →", 0xFF14B8A6.toInt(), 0x2614B8A6) {
                activeTab = TAB_HEALTH
                renderCurrentTab()
            }.apply {
                layoutParams =
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply { marginStart = dp(8) }
            }
        )
        healthCard.addView(mealBtnRow)
        bodyContainer.addView(healthCard)

        // 3. Goal & Motivation Card
        val goalCard = card()
        goalCard.addView(
            labelView(
                "${model.goalTitle} · ${MotivationEngine.formatStreakLabel(model.streakDays)}",
                0xFFA78BFA.toInt(),
                12f,
                bold = true,
            )
        )
        goalCard.addView(
            labelView(
                "${model.dailyMetricLabel}: ${model.dailyMetricToday} / ${model.dailyMetricTarget} today",
                0xFFF1F5F9.toInt(),
                15f,
                bold = true,
                topDp = 4,
            )
        )
        goalCard.addView(labelView("“${model.quote}”", 0xFFCBD5E1.toInt(), 13f, topDp = 6))
        val goalBtns =
            LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                layoutParams =
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply { topMargin = dp(8) }
            }
        goalBtns.addView(
            pillButton("+1 ${model.dailyMetricLabel}", 0xFF10B981.toInt(), 0x2610B981) {
                incrementGoalToday(model.date, 1)
            }
        )
        goalBtns.addView(
            pillButton("Next Quote ↻", 0xFFA78BFA.toInt(), 0x26A78BFA) {
                store.quoteOffset += 1
                WidgetUpdater.updateAll(this)
                renderCurrentTab()
            }.apply {
                layoutParams =
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply { marginStart = dp(8) }
            }
        )
        goalCard.addView(goalBtns)
        bodyContainer.addView(goalCard)

        // 4. Pin Widgets to Home Screen Card
        val pinCard = card()
        pinCard.addView(labelView("HOME SCREEN WIDGETS", 0xFF14B8A6.toInt(), 12f, bold = true))
        pinCard.addView(
            labelView(
                "Add these live widgets to your Android home screen (or long-press your home screen → Widgets → NOVA).",
                0xFF94A3B8.toInt(),
                12f,
                topDp = 4,
            )
        )
        val widgets =
            listOf(
                "Command Center (4×4 All-in-One)" to NovaCommandWidgetProvider::class.java,
                "Live Timetable & Links (4×3)" to NovaTimetableWidgetProvider::class.java,
                "Health, Steps & Calorie Budget (4×2)" to NovaHealthWidgetProvider::class.java,
                "Goals, Streak & Motivation (4×2)" to NovaMotivationWidgetProvider::class.java,
            )
        widgets.forEach { (title, cls) ->
            val row =
                LinearLayout(this).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                    layoutParams =
                        LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            LinearLayout.LayoutParams.WRAP_CONTENT,
                        ).apply { topMargin = dp(8) }
                }
            row.addView(
                TextView(this).apply {
                    text = title
                    textSize = 13f
                    setTextColor(0xFFF1F5F9.toInt())
                    layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                }
            )
            row.addView(
                pillButton("Pin Widget", 0xFF14B8A6.toInt(), 0x2614B8A6) {
                    pinWidget(cls, title)
                }
            )
            pinCard.addView(row)
        }
        bodyContainer.addView(pinCard)
    }

    private fun renderScheduleTab(model: NovaDashboardModel) {
        val headerCard = card()
        val schedHeader =
            LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
        schedHeader.addView(
            labelView("TODAY'S TIMETABLE · ${model.date}", 0xFF14B8A6.toInt(), 12f, bold = true).apply {
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            }
        )
        schedHeader.addView(
            pillButton("+ Add Block", 0xFF10B981.toInt(), 0x2610B981) {
                showTimetableBlockDialog(null)
            }
        )
        headerCard.addView(schedHeader)
        if (!model.sprintBuild.isNullOrBlank()) {
            headerCard.addView(labelView(model.sprintBuild, 0xFFCBD5E1.toInt(), 13f, topDp = 4))
        }
        val activeId = model.timetableState.activeBlock?.id
        model.timetableState.allBlocks.forEach { block ->
            val isActive = block.id == activeId
            val blockBox =
                LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(dp(10), dp(8), dp(10), dp(8))
                    background =
                        roundedBox(
                            if (isActive) 0xFF162A32.toInt() else 0xFF0E181D.toInt(),
                            if (isActive) 0xFF14B8A6.toInt() else 0xFF1D3038.toInt(),
                            10,
                        )
                    layoutParams =
                        LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            LinearLayout.LayoutParams.WRAP_CONTENT,
                        ).apply { topMargin = dp(8) }
                }
            val topLabel =
                if (isActive) "NOW · ${block.startLocal}–${block.endLocal} · ${block.title}"
                else if (block.done) "✓ ${block.startLocal}–${block.endLocal} · ${block.title}"
                else "${block.startLocal}–${block.endLocal} · ${block.title}"
            blockBox.addView(
                labelView(
                    topLabel,
                    if (isActive) 0xFF14B8A6.toInt() else if (block.done) 0xFF64748B.toInt() else 0xFFF1F5F9.toInt(),
                    13f,
                    bold = true,
                )
            )
            blockBox.addView(labelView(block.subtitle, 0xFF94A3B8.toInt(), 11f, topDp = 2))
            if (block.links.isNotEmpty()) {
                val linksRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
                block.links.forEach { link ->
                    linksRow.addView(
                        pillButton("${link.label} ↗", 0xFF38BDF8.toInt(), 0x2038BDF8) {
                            startActivity(FoodAppRouter.safeHttpsIntent(link.url))
                        }.apply {
                            layoutParams =
                                LinearLayout.LayoutParams(
                                    LinearLayout.LayoutParams.WRAP_CONTENT,
                                    LinearLayout.LayoutParams.WRAP_CONTENT,
                                ).apply { marginEnd = dp(6) }
                        }
                    )
                }
                blockBox.addView(
                    HorizontalScrollView(this).apply {
                        isHorizontalScrollBarEnabled = false
                        addView(linksRow)
                        layoutParams =
                            LinearLayout.LayoutParams(
                                LinearLayout.LayoutParams.MATCH_PARENT,
                                LinearLayout.LayoutParams.WRAP_CONTENT,
                            ).apply { topMargin = dp(6) }
                    }
                )
            }
            headerCard.addView(blockBox)
        }
        bodyContainer.addView(headerCard)

        val customTemplates = store.getCustomTimetableTemplates().filter { !it.deleted }
        val customCard = card()
        val customHeader =
            LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
        customHeader.addView(
            labelView("CUSTOM RECURRING TIMETABLE (${customTemplates.size})", 0xFF38BDF8.toInt(), 12f, bold = true).apply {
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            }
        )
        customHeader.addView(
            pillButton("+ New", 0xFF38BDF8.toInt(), 0x2038BDF8) {
                showTimetableBlockDialog(null)
            }
        )
        customCard.addView(customHeader)
        if (customTemplates.isEmpty()) {
            customCard.addView(
                labelView(
                    "Showing default starter blocks. Tap + Add Block above or customize on personal.buildora.work/plan to own every time slot and link.",
                    0xFF94A3B8.toInt(),
                    12f,
                    topDp = 6,
                )
            )
        } else {
            val dayNames = arrayOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")
            customTemplates.forEach { tpl ->
                val row =
                    LinearLayout(this).apply {
                        orientation = LinearLayout.VERTICAL
                        setPadding(dp(10), dp(8), dp(10), dp(8))
                        background = roundedBox(0xFF0E181D.toInt(), 0xFF1D3038.toInt(), 10)
                        layoutParams =
                            LinearLayout.LayoutParams(
                                LinearLayout.LayoutParams.MATCH_PARENT,
                                LinearLayout.LayoutParams.WRAP_CONTENT,
                            ).apply { topMargin = dp(8) }
                    }
                val daysStr = tpl.days.sorted().joinToString(",") { dayNames.getOrElse(it) { "" } }
                row.addView(labelView("${tpl.startLocal} · ${tpl.title} (${tpl.durationMinutes}m)", 0xFFF1F5F9.toInt(), 13f, bold = true))
                row.addView(labelView("${tpl.kind.uppercase(Locale.US)} · $daysStr", 0xFF94A3B8.toInt(), 11f, topDp = 2))
                val btns =
                    LinearLayout(this).apply {
                        orientation = LinearLayout.HORIZONTAL
                        layoutParams =
                            LinearLayout.LayoutParams(
                                LinearLayout.LayoutParams.MATCH_PARENT,
                                LinearLayout.LayoutParams.WRAP_CONTENT,
                            ).apply { topMargin = dp(6) }
                    }
                btns.addView(
                    pillButton("Edit", 0xFF14B8A6.toInt(), 0x2614B8A6) {
                        showTimetableBlockDialog(tpl)
                    }
                )
                btns.addView(
                    pillButton("Delete", 0xFFEF4444.toInt(), 0x26EF4444) {
                        store.deleteCustomTimetableTemplate(tpl.id)
                        WidgetUpdater.updateAll(this)
                        ReminderScheduler.scheduleAll(this)
                        renderCurrentTab()
                        if (store.isPairedCached) {
                            lifecycleScope.launch {
                                runCatching { NovaApi(secrets).deleteTimetableBlock(tpl.id) }
                                    .onSuccess {
                                        NovaSyncCoordinator.refreshAll(this@MainActivity, uploadFullHealth = false)
                                        renderCurrentTab()
                                    }
                            }
                        }
                    }.apply {
                        layoutParams =
                            LinearLayout.LayoutParams(
                                LinearLayout.LayoutParams.WRAP_CONTENT,
                                LinearLayout.LayoutParams.WRAP_CONTENT,
                            ).apply { marginStart = dp(8) }
                    }
                )
                row.addView(btns)
                customCard.addView(row)
            }
        }
        bodyContainer.addView(customCard)

        if (model.todos.isNotEmpty()) {
            val todoCard = card()
            todoCard.addView(labelView("OPEN TASKS", 0xFFA78BFA.toInt(), 12f, bold = true))
            model.todos.forEach { todo ->
                val row =
                    LinearLayout(this).apply {
                        orientation = LinearLayout.HORIZONTAL
                        gravity = Gravity.CENTER_VERTICAL
                        layoutParams =
                            LinearLayout.LayoutParams(
                                LinearLayout.LayoutParams.MATCH_PARENT,
                                LinearLayout.LayoutParams.WRAP_CONTENT,
                            ).apply { topMargin = dp(8) }
                    }
                row.addView(
                    TextView(this).apply {
                        text = "[${todo.priority}] ${todo.text}"
                        textSize = 13f
                        setTextColor(0xFFF1F5F9.toInt())
                        layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                    }
                )
                row.addView(
                    pillButton("Focus ↗", 0xFFA78BFA.toInt(), 0x26A78BFA) {
                        startActivity(FoodAppRouter.safeHttpsIntent(todo.url))
                    }
                )
                todoCard.addView(row)
            }
            bodyContainer.addView(todoCard)
        }

        val linksCard = card()
        val linksHeader =
            LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
        linksHeader.addView(
            labelView("QUICK LINKS", 0xFF38BDF8.toInt(), 12f, bold = true).apply {
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            }
        )
        linksHeader.addView(
            pillButton("+ Add Link", 0xFF14B8A6.toInt(), 0x2614B8A6) { showAddLinkDialog() }
        )
        linksCard.addView(linksHeader)
        val customUrls = store.getCustomQuickLinks().map { it.url }.toSet()
        model.quickLinks.forEach { link ->
            val row =
                LinearLayout(this).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                    layoutParams =
                        LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            LinearLayout.LayoutParams.WRAP_CONTENT,
                        ).apply { topMargin = dp(8) }
                }
            row.addView(
                TextView(this).apply {
                    text = "${link.label}\n${link.url}"
                    textSize = 12f
                    setTextColor(0xFFF1F5F9.toInt())
                    layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                    setOnClickListener { startActivity(FoodAppRouter.safeHttpsIntent(link.url)) }
                }
            )
            if (link.url in customUrls) {
                row.addView(
                    pillButton("Remove", 0xFFEF4444.toInt(), 0x26EF4444) {
                        store.removeCustomQuickLink(link.url)
                        WidgetUpdater.updateAll(this)
                        renderCurrentTab()
                    }
                )
            }
            linksCard.addView(row)
        }
        bodyContainer.addView(linksCard)
    }

    private fun renderHealthTab(model: NovaDashboardModel) {
        val cal = model.calorieBudgetState
        val overview = card(active = true)
        overview.addView(labelView("CALORIES CONSUMED VS BUDGET", 0xFFF59E0B.toInt(), 12f, bold = true))
        overview.addView(
            labelView(
                "${cal.consumedKcal} / ${cal.effectiveBudgetKcal} kcal",
                0xFFF1F5F9.toInt(),
                22f,
                bold = true,
                topDp = 4,
            )
        )
        overview.addView(
            labelView(
                if (cal.isOverBudget) "Over budget by ${-cal.remainingKcal} kcal"
                else "${cal.remainingKcal} kcal left today" +
                    if (store.includeActiveBurnInBudget) " (includes ${cal.activeBurnKcal} active burn)" else "",
                if (cal.isOverBudget) 0xFFEF4444.toInt() else 0xFF10B981.toInt(),
                13f,
                topDp = 2,
            )
        )
        overview.addView(
            ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
                max = 100
                progress = cal.progressPercent
                layoutParams =
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        dp(8),
                    ).apply { topMargin = dp(8) }
            }
        )
        val macros =
            buildList {
                model.proteinGrams?.let { add("P ${it.toInt()}g") }
                model.carbsGrams?.let { add("C ${it.toInt()}g") }
                model.fatGrams?.let { add("F ${it.toInt()}g") }
            }
        val vitalsLine =
            listOfNotNull(
                "Steps ${model.steps}/${model.stepGoal}",
                "Active ${model.activeCalories} kcal",
                model.sleepMinutes?.let { "Sleep ${it / 60}h ${it % 60}m" },
                model.weightKg?.let { String.format(Locale.US, "Weight %.1f kg", it) },
                model.hydrationMl?.let { "Water ${it} ml" },
            ).joinToString(" · ")
        overview.addView(labelView(vitalsLine, 0xFF94A3B8.toInt(), 12f, topDp = 8))
        if (macros.isNotEmpty()) {
            overview.addView(labelView("Health Connect macros: ${macros.joinToString(" · ")}", 0xFF38BDF8.toInt(), 12f, topDp = 4))
        }
        if (!model.nutritionGranted) {
            overview.addView(
                labelView(
                    "Grant Nutrition read permission in Setup to read food calories directly from Health Connect.",
                    0xFFF59E0B.toInt(),
                    12f,
                    topDp = 6,
                )
            )
        }
        bodyContainer.addView(overview)

        // 2pm / 6pm / 9pm Meal Checkpoints (read-only from Health Connect)
        val mealsCard = card()
        mealsCard.addView(labelView("MEAL CHECKPOINTS (READ-ONLY FROM HEALTH CONNECT)", 0xFF14B8A6.toInt(), 12f, bold = true))
        cal.meals.forEach { meal ->
            val box =
                LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(dp(10), dp(8), dp(10), dp(8))
                    background = roundedBox(0xFF0E181D.toInt(), 0xFF1D3038.toInt(), 10)
                    layoutParams =
                        LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            LinearLayout.LayoutParams.WRAP_CONTENT,
                        ).apply { topMargin = dp(8) }
                }
            val badge =
                when (meal.status) {
                    MealCheckStatus.LOGGED -> "Logged (${meal.loggedKcal} kcal)"
                    MealCheckStatus.DUE_NOW -> "DUE NOW — not logged in Health Connect"
                    MealCheckStatus.DISMISSED -> "Skipped today"
                    MealCheckStatus.UPCOMING -> "Scheduled at ${meal.timeLabel}"
                }
            box.addView(labelView("${meal.timeLabel} · ${meal.label}", 0xFFF1F5F9.toInt(), 14f, bold = true))
            box.addView(
                labelView(
                    badge,
                    when (meal.status) {
                        MealCheckStatus.LOGGED -> 0xFF10B981.toInt()
                        MealCheckStatus.DUE_NOW -> 0xFFF59E0B.toInt()
                        else -> 0xFF94A3B8.toInt()
                    },
                    12f,
                    topDp = 2,
                )
            )
            val actions =
                LinearLayout(this).apply {
                    orientation = LinearLayout.HORIZONTAL
                    layoutParams =
                        LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            LinearLayout.LayoutParams.WRAP_CONTENT,
                        ).apply { topMargin = dp(6) }
                }
            actions.addView(
                pillButton("Open Food App", 0xFFF59E0B.toInt(), 0x2BF59E0B) {
                    startActivity(FoodAppRouter.launchFoodLoggerIntent(this))
                }
            )
            if (meal.status != MealCheckStatus.LOGGED && meal.status != MealCheckStatus.DISMISSED) {
                actions.addView(
                    pillButton("Skip", 0xFF94A3B8.toInt(), 0xFF192830.toInt()) {
                        store.dismissMealForDate(model.date, meal.slot)
                        WidgetUpdater.updateAll(this)
                        renderCurrentTab()
                    }.apply {
                        layoutParams =
                            LinearLayout.LayoutParams(
                                LinearLayout.LayoutParams.WRAP_CONTENT,
                                LinearLayout.LayoutParams.WRAP_CONTENT,
                            ).apply { marginStart = dp(6) }
                    }
                )
            }
            box.addView(actions)
            mealsCard.addView(box)
        }
        bodyContainer.addView(mealsCard)

        // Calorie & Reminder Settings Card
        val settingsCard = card()
        settingsCard.addView(labelView("BUDGET & REMINDER SETTINGS", 0xFF14B8A6.toInt(), 12f, bold = true))

        val budgetInput = styledInput("Daily Calorie Budget (kcal)", store.calorieBudget.toString(), InputType.TYPE_CLASS_NUMBER)
        val stepsInput = styledInput("Daily Step Goal", store.stepGoal.toString(), InputType.TYPE_CLASS_NUMBER)
        val lunchInput = styledInput("Lunch time (HH:mm)", store.lunchTime, InputType.TYPE_CLASS_TEXT)
        val snackInput = styledInput("Snacks time (HH:mm)", store.snackTime, InputType.TYPE_CLASS_TEXT)
        val dinnerInput = styledInput("Dinner time (HH:mm)", store.dinnerTime, InputType.TYPE_CLASS_TEXT)
        val burnSwitch =
            Switch(this).apply {
                text = "Add Active Burn calories to daily budget"
                isChecked = store.includeActiveBurnInBudget
                setTextColor(0xFFF1F5F9.toInt())
                setPadding(0, dp(8), 0, dp(8))
            }

        settingsCard.addView(labelView("Daily Calorie Budget (kcal)", 0xFF94A3B8.toInt(), 11f, topDp = 8))
        settingsCard.addView(budgetInput)
        settingsCard.addView(labelView("Daily Step Goal", 0xFF94A3B8.toInt(), 11f, topDp = 8))
        settingsCard.addView(stepsInput)
        settingsCard.addView(burnSwitch)
        settingsCard.addView(labelView("Meal Reminder Times (HH:mm)", 0xFF94A3B8.toInt(), 11f, topDp = 6))
        settingsCard.addView(lunchInput)
        settingsCard.addView(snackInput)
        settingsCard.addView(dinnerInput)

        val saveBtnRow =
            LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                layoutParams =
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply { topMargin = dp(10) }
            }
        saveBtnRow.addView(
            pillButton("Save Health Settings", 0xFF14B8A6.toInt(), 0x2614B8A6) {
                budgetInput.text.toString().toIntOrNull()?.let { store.calorieBudget = it }
                stepsInput.text.toString().toIntOrNull()?.let { store.stepGoal = it }
                store.includeActiveBurnInBudget = burnSwitch.isChecked
                val timeRegex = Regex("^([01]\\d|2[0-3]):[0-5]\\d$")
                lunchInput.text.toString().trim().takeIf { timeRegex.matches(it) }?.let { store.lunchTime = it }
                snackInput.text.toString().trim().takeIf { timeRegex.matches(it) }?.let { store.snackTime = it }
                dinnerInput.text.toString().trim().takeIf { timeRegex.matches(it) }?.let { store.dinnerTime = it }
                ReminderScheduler.scheduleAll(this)
                WidgetUpdater.updateAll(this)
                statusBanner.text = "Saved calorie budget, meal times & refreshed widgets."
                renderCurrentTab()
            }
        )
        saveBtnRow.addView(
            pillButton("Pick Food App", 0xFFF59E0B.toInt(), 0x2BF59E0B) {
                showFoodAppPickerDialog()
            }.apply {
                layoutParams =
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply { marginStart = dp(8) }
            }
        )
        settingsCard.addView(saveBtnRow)
        bodyContainer.addView(settingsCard)
    }

    private fun renderGoalsTab(model: NovaDashboardModel) {
        val goalCard = card(active = true)
        goalCard.addView(labelView("PERSONAL GOAL & STREAK", 0xFF14B8A6.toInt(), 12f, bold = true))
        goalCard.addView(labelView(model.goalTitle, 0xFFF1F5F9.toInt(), 20f, bold = true, topDp = 4))
        goalCard.addView(labelView(model.goalWhy, 0xFFCBD5E1.toInt(), 13f, topDp = 4))
        goalCard.addView(
            labelView(
                "${MotivationEngine.formatStreakLabel(model.streakDays)}   ·   Milestones: ${model.milestonesDone}/${model.milestonesTotal}",
                0xFFA78BFA.toInt(),
                13f,
                bold = true,
                topDp = 8,
            )
        )
        if (model.nextMilestone != null) {
            goalCard.addView(labelView("Next milestone: ${model.nextMilestone}", 0xFF94A3B8.toInt(), 12f, topDp = 4))
        }
        goalCard.addView(
            labelView(
                "${model.dailyMetricLabel}: ${model.dailyMetricToday} / ${model.dailyMetricTarget} today",
                0xFF10B981.toInt(),
                16f,
                bold = true,
                topDp = 10,
            )
        )
        val btnRow =
            LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                layoutParams =
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply { topMargin = dp(8) }
            }
        btnRow.addView(
            pillButton("-1", 0xFF94A3B8.toInt(), 0xFF192830.toInt()) {
                incrementGoalToday(model.date, -1)
            }
        )
        btnRow.addView(
            pillButton("+1 ${model.dailyMetricLabel}", 0xFF10B981.toInt(), 0x2610B981) {
                incrementGoalToday(model.date, 1)
            }.apply {
                layoutParams =
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply { marginStart = dp(8) }
            }
        )
        btnRow.addView(
            pillButton("Open Goal Page ↗", 0xFF14B8A6.toInt(), 0x2614B8A6) {
                startActivity(FoodAppRouter.safeHttpsIntent("https://personal.buildora.work/goal"))
            }.apply {
                layoutParams =
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply { marginStart = dp(8) }
            }
        )
        goalCard.addView(btnRow)
        bodyContainer.addView(goalCard)

        val motCard = card()
        motCard.addView(labelView("MOTIVATION MACHINE", 0xFFA78BFA.toInt(), 12f, bold = true))
        motCard.addView(labelView("“${model.quote}”", 0xFFF1F5F9.toInt(), 16f, bold = true, topDp = 6))
        val motBtns =
            LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                layoutParams =
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply { topMargin = dp(10) }
            }
        motBtns.addView(
            pillButton("Next Quote ↻", 0xFFA78BFA.toInt(), 0x26A78BFA) {
                store.quoteOffset += 1
                WidgetUpdater.updateAll(this)
                renderCurrentTab()
            }
        )
        motBtns.addView(
            pillButton("+ Add Personal Reminder", 0xFF14B8A6.toInt(), 0x2614B8A6) {
                showAddMotivationDialog()
            }.apply {
                layoutParams =
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply { marginStart = dp(8) }
            }
        )
        motCard.addView(motBtns)

        motCard.addView(labelView("Your Motivation Deck (${model.quoteDeck.size})", 0xFF94A3B8.toInt(), 12f, bold = true, topDp = 12))
        model.quoteDeck.forEach { q ->
            motCard.addView(labelView("• $q", 0xFFCBD5E1.toInt(), 12f, topDp = 6))
        }
        bodyContainer.addView(motCard)
    }

    private fun renderSetupTab() {
        // 1. Permissions & Alerts Checklist
        val permCard = card(active = true)
        permCard.addView(labelView("PERMISSIONS & BACKGROUND SYNC", 0xFF14B8A6.toInt(), 12f, bold = true))

        val coreOk = grantedPermissions.containsAll(HealthReader.corePermissions)
        val nutrOk = HealthReader.nutritionPermission in grantedPermissions
        val bgSupported = HealthReader.isBackgroundReadAvailable(this)
        val bgOk = HealthReader.backgroundReadPermission in grantedPermissions
        val notifOk = NotificationHelper.hasNotificationPermission(this)
        val exactOk =
            Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
                getSystemService(AlarmManager::class.java)?.canScheduleExactAlarms() == true

        permCard.addView(
            labelView(
                "• Health Connect Core (Steps/Weight/Sleep): ${if (coreOk) "Granted" else "Needed"}\n" +
                    "• Health Connect Nutrition (Food Calories): ${if (nutrOk) "Granted" else "Needed"}\n" +
                    "• Background Health Read: ${if (bgOk) "Granted" else if (bgSupported) "Available — grant for auto-widget sync" else "Not supported by this Health Connect version"}\n" +
                    "• Notifications (2p/6p/9p Meals): ${if (notifOk) "Granted" else "Needed"}\n" +
                    "• Exact Timetable Alarms: ${if (exactOk) "Granted" else "Optional — tap to allow exact alarm transitions"}",
                0xFFCBD5E1.toInt(),
                12f,
                topDp = 6,
            )
        )

        fun actionBtn(label: String, onClick: () -> Unit) {
            permCard.addView(
                Button(this).apply {
                    text = label
                    setOnClickListener { if (!busy) onClick() }
                    layoutParams =
                        LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            LinearLayout.LayoutParams.WRAP_CONTENT,
                        ).apply { topMargin = dp(6) }
                }
            )
        }

        actionBtn("Grant Health Connect permissions (incl. Nutrition)") {
            if (HealthConnectClient.getSdkStatus(this) == HealthConnectClient.SDK_AVAILABLE) {
                val perms =
                    if (bgSupported) HealthReader.permissions + HealthReader.backgroundReadPermission
                    else HealthReader.permissions
                permissionRequest.launch(perms)
            } else {
                statusBanner.text = "Install or update Health Connect, then return here."
                startActivity(
                    Intent(
                        Intent.ACTION_VIEW,
                        Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata"),
                    )
                )
            }
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !notifOk) {
            actionBtn("Allow Meal & Timetable Notifications") {
                notifPermissionRequest.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !exactOk) {
            actionBtn("Allow Exact Alarms (for 2pm/6pm/9pm & Timetable ticks)") {
                runCatching {
                    startActivity(
                        Intent(
                            Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                            Uri.parse("package:$packageName"),
                        )
                    )
                }
            }
        }

        val mealSwitch =
            Switch(this).apply {
                text = "Meal logging reminders (2pm Lunch, 6pm Snacks, 9pm Dinner)"
                isChecked = store.mealRemindersEnabled
                setTextColor(0xFFF1F5F9.toInt())
                setOnCheckedChangeListener { _, checked ->
                    store.mealRemindersEnabled = checked
                    ReminderScheduler.scheduleAll(this@MainActivity)
                }
            }
        val timetableSwitch =
            Switch(this).apply {
                text = "Timetable block transition notifications"
                isChecked = store.timetableAlertsEnabled
                setTextColor(0xFFF1F5F9.toInt())
                setOnCheckedChangeListener { _, checked ->
                    store.timetableAlertsEnabled = checked
                    ReminderScheduler.scheduleAll(this@MainActivity)
                }
            }
        val motSwitch =
            Switch(this).apply {
                text = "Morning & evening goal motivation nudges"
                isChecked = store.motivationRemindersEnabled
                setTextColor(0xFFF1F5F9.toInt())
                setOnCheckedChangeListener { _, checked ->
                    store.motivationRemindersEnabled = checked
                    ReminderScheduler.scheduleAll(this@MainActivity)
                }
            }
        permCard.addView(mealSwitch)
        permCard.addView(timetableSwitch)
        permCard.addView(motSwitch)

        actionBtn("Test 2pm Meal Notification Now") {
            val model = store.loadResolvedModel(System.currentTimeMillis(), ZoneId.systemDefault())
            NotificationHelper.showMealReminder(
                context = this,
                slot = MealSlot.LUNCH,
                mealLabel = "Lunch",
                consumedKcal = model.calorieBudgetState.consumedKcal,
                budgetKcal = model.calorieBudgetState.effectiveBudgetKcal,
                remainingKcal = model.calorieBudgetState.remainingKcal,
            )
            statusBanner.text = "Sent test 2pm Lunch notification."
        }
        actionBtn("Test Timetable Notification Now") {
            val model = store.loadResolvedModel(System.currentTimeMillis(), ZoneId.systemDefault())
            val block =
                model.timetableState.activeBlock
                    ?: model.timetableState.nextBlock
                    ?: model.timetableState.allBlocks.firstOrNull()
            if (block != null) {
                NotificationHelper.showTimetableTransition(this, block)
                statusBanner.text = "Sent test notification for \"${block.title}\"."
            } else {
                statusBanner.text = "Add a timetable block first to test block alerts."
            }
        }
        bodyContainer.addView(permCard)

        // 2. NOVA Cloud Pairing & Sync Card (preserving all existing workflows)
        val syncCard = card()
        syncCard.addView(labelView("NOVA CLOUD PAIRING & SYNC", 0xFF14B8A6.toInt(), 12f, bold = true))
        val pairingText =
            TextView(this).apply {
                text = syncPrefs.getString("pairingNotice", if (store.isPairedCached) "Connected to your NOVA account." else "Not paired yet.")
                textSize = 14f
                setTextColor(0xFFF1F5F9.toInt())
                setTextIsSelectable(true)
                setPadding(0, dp(6), 0, dp(6))
            }
        syncCard.addView(pairingText)

        fun syncBtn(label: String, action: () -> Unit) {
            syncCard.addView(
                Button(this).apply {
                    text = label
                    setOnClickListener { if (!busy) action() }
                    layoutParams =
                        LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            LinearLayout.LayoutParams.WRAP_CONTENT,
                        ).apply { topMargin = dp(6) }
                }
            )
        }

        syncBtn("Pair with NOVA") {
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
                    "Pairing code: ${response.getString("pairingCode")}\nExpires: ${response.getString("expiresAt")}\nEnter this code in personal.buildora.work Health → Connections."
                syncPrefs.edit().putString("pairingNotice", notice).apply()
                pairingText.text = notice
                statusBanner.text = "Waiting for website approval."
            }
        }

        syncBtn("Check connection") {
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
                                java.time.format.FormatStyle.MEDIUM
                            )
                                .withZone(ZoneId.systemDefault())
                                .format(Instant.parse(it))
                        }.getOrDefault(it)
                    } ?: "Not synced yet"
                statusBanner.text =
                    if (paired) "Paired. Last sync: $lastSync"
                    else "Not paired. Enter and approve the pairing code on the website."
            }
        }

        syncBtn("Sync now (Health + Widgets)") {
            runOperation {
                val res = NovaSyncCoordinator.refreshAll(this@MainActivity, uploadFullHealth = true)
                if (res.error != null) throw IllegalStateException(res.error)
                statusBanner.text =
                    res.nutritionSkippedNote
                        ?: "Synced ${res.healthRecordsUploaded} records & refreshed widgets."
                pairingText.text = "Connected to your NOVA account."
                syncPrefs.edit().putString("pairingNotice", "Connected to your NOVA account.").apply()
            }
        }

        syncBtn("Open NOVA Health → Connections") {
            startActivity(FoodAppRouter.safeHttpsIntent("https://personal.buildora.work/health?view=connections"))
        }

        syncBtn("Privacy and permissions") {
            startActivity(Intent(this, PrivacyActivity::class.java))
        }

        syncBtn("Reset local pairing") {
            AlertDialog.Builder(this)
                .setMessage(
                    "First disconnect this device in NOVA Health → Connections. Reset removes this phone's credential and sync checkpoint; uploaded records stay in your account."
                )
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Reset") { _, _ ->
                    secrets.reset()
                    syncPrefs.edit().clear().apply()
                    store.isPairedCached = false
                    pairingText.text = ""
                    statusBanner.text = "Local pairing removed. Pair again to sync."
                    renderCurrentTab()
                }
                .show()
        }

        bodyContainer.addView(syncCard)
    }

    private fun incrementGoalToday(date: String, delta: Int) {
        store.incrementLocalGoalMetric(date, delta)
        WidgetUpdater.updateAll(this)
        renderCurrentTab()
        if (store.isPairedCached) {
            lifecycleScope.launch {
                runCatching {
                    NovaApi(secrets).postWidgetAction(
                        JSONObject()
                            .put("action", "increment_goal_metric")
                            .put("date", date)
                            .put("delta", delta)
                    )
                }.onSuccess {
                    NovaSyncCoordinator.refreshAll(this@MainActivity, uploadFullHealth = false)
                    renderCurrentTab()
                }
            }
        }
    }

    private fun pinWidget(providerClass: Class<*>, title: String) {
        val manager = AppWidgetManager.getInstance(this)
        if (manager.isRequestPinAppWidgetSupported) {
            val component = ComponentName(this, providerClass)
            val ok = manager.requestPinAppWidget(component, null, null)
            statusBanner.text =
                if (ok) "Confirm adding \"$title\" on your home screen."
                else "Long-press your home screen → Widgets → NOVA to place $title."
        } else {
            statusBanner.text = "Your launcher requires adding widgets manually: long-press home screen → Widgets → NOVA."
        }
    }

    private fun showAddLinkDialog() {
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(12), dp(20), dp(4))
        }
        val labelEt = EditText(this).apply { hint = "Label (e.g. YC Startup Board)" }
        val urlEt = EditText(this).apply {
            hint = "https://..."
            inputType = InputType.TYPE_TEXT_VARIATION_URI
        }
        box.addView(labelEt)
        box.addView(urlEt)
        AlertDialog.Builder(this)
            .setTitle("Add Quick Link to Widgets")
            .setView(box)
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Save") { _, _ ->
                val l = labelEt.text.toString().trim()
                val u = urlEt.text.toString().trim()
                if (l.isNotEmpty() && u.startsWith("https://")) {
                    store.addCustomQuickLink(l, u)
                    WidgetUpdater.updateAll(this)
                    renderCurrentTab()
                } else {
                    statusBanner.text = "Enter a label and a valid https:// URL."
                }
            }
            .show()
    }

    private fun showAddMotivationDialog() {
        val input = EditText(this).apply { hint = "Why this goal matters to me…" }
        val wrap = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(12), dp(20), dp(4))
            addView(input)
        }
        AlertDialog.Builder(this)
            .setTitle("Add Personal Reminder")
            .setView(wrap)
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Add") { _, _ ->
                val text = input.text.toString().trim()
                if (text.isNotEmpty()) {
                    store.addCustomMotivationQuote(text)
                    WidgetUpdater.updateAll(this)
                    renderCurrentTab()
                    if (store.isPairedCached) {
                        lifecycleScope.launch {
                            runCatching {
                                NovaApi(secrets).postWidgetAction(
                                    JSONObject()
                                        .put("action", "add_motivation")
                                        .put("text", text)
                                )
                            }
                        }
                    }
                }
            }
            .show()
    }

    private fun showTimetableBlockDialog(existing: CustomTimetableTemplate?) {
        val kinds = listOf("focus", "work", "study", "health", "meal", "event")
        val dayLabels = listOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")
        val titleEt = EditText(this).apply {
            hint = "Block title (e.g. Deep Focus)"
            setText(existing?.title ?: "")
        }
        val subEt = EditText(this).apply {
            hint = "Subtitle / goal (optional)"
            setText(existing?.subtitle ?: "")
        }
        val startEt = EditText(this).apply {
            hint = "Start HH:MM (e.g. 09:00)"
            setText(existing?.startLocal ?: "09:00")
        }
        val durEt = EditText(this).apply {
            hint = "Duration in minutes (5-720)"
            inputType = InputType.TYPE_CLASS_NUMBER
            setText((existing?.durationMinutes ?: 60).toString())
        }
        val kindSpinner = Spinner(this).apply {
            adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, kinds)
            val idx = kinds.indexOf(existing?.kind ?: "focus")
            if (idx >= 0) setSelection(idx)
        }
        val linkLabelEt = EditText(this).apply {
            hint = "Action link label (optional)"
            setText(existing?.links?.firstOrNull()?.label ?: "")
        }
        val linkUrlEt = EditText(this).apply {
            hint = "Link URL (https://... or /plan)"
            inputType = InputType.TYPE_TEXT_VARIATION_URI
            setText(existing?.links?.firstOrNull()?.url ?: "")
        }
        val selectedDays = (existing?.days ?: listOf(1, 2, 3, 4, 5)).toMutableSet()
        val dayRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        val dayRow2 = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        dayLabels.forEachIndexed { idx, lbl ->
            val cb = CheckBox(this).apply {
                text = lbl
                isChecked = idx in selectedDays
                setOnCheckedChangeListener { _, checked ->
                    if (checked) selectedDays.add(idx) else selectedDays.remove(idx)
                }
            }
            if (idx < 4) dayRow.addView(cb) else dayRow2.addView(cb)
        }

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(12), dp(20), dp(4))
            addView(titleEt)
            addView(subEt)
            addView(startEt)
            addView(durEt)
            addView(kindSpinner)
            addView(dayRow)
            addView(dayRow2)
            addView(linkLabelEt)
            addView(linkUrlEt)
        }
        val scroller = ScrollView(this).apply { addView(container) }

        AlertDialog.Builder(this)
            .setTitle(if (existing == null) "Add Timetable Block" else "Edit Timetable Block")
            .setView(scroller)
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Save") { _, _ ->
                val title = titleEt.text.toString().trim()
                val start = startEt.text.toString().trim()
                val rawDur = durEt.text.toString().toIntOrNull() ?: 60
                val linkLabel = linkLabelEt.text.toString().trim()
                val linkUrl = linkUrlEt.text.toString().trim()

                if (title.isEmpty() || !Regex("^([01]\\d|2[0-3]):[0-5]\\d$").matches(start) || selectedDays.isEmpty()) {
                    statusBanner.text = "Enter a title, valid HH:MM start time, and at least one day."
                    return@setPositiveButton
                }
                val startParts = start.split(":")
                val startMins = startParts[0].toInt() * 60 + startParts[1].toInt()
                val maxDur = max(5, 1440 - startMins)
                val dur = rawDur.coerceIn(5, maxDur.coerceAtMost(720))

                val validUrl =
                    linkUrl.isEmpty() ||
                        linkUrl.startsWith("https://") ||
                        (linkUrl.startsWith("/") && !linkUrl.startsWith("//"))
                if (!validUrl) {
                    statusBanner.text = "Action link must start with https:// or /."
                    return@setPositiveButton
                }

                val links =
                    if (linkUrl.isNotEmpty()) {
                        listOf(ActionLink(linkLabel.ifEmpty { "Open" }, linkUrl))
                    } else {
                        emptyList()
                    }
                val tpl = CustomTimetableTemplate(
                    id = existing?.id ?: "blk_${UUID.randomUUID().toString().take(8)}",
                    title = title,
                    subtitle = subEt.text.toString().trim(),
                    startLocal = start,
                    durationMinutes = dur,
                    days = selectedDays.sorted(),
                    kind = kinds.getOrElse(kindSpinner.selectedItemPosition) { "focus" },
                    links = links,
                    enabled = true,
                    updatedAt = System.currentTimeMillis(),
                    deleted = false,
                )
                store.saveCustomTimetableTemplate(tpl)
                WidgetUpdater.updateAll(this)
                ReminderScheduler.scheduleAll(this)
                renderCurrentTab()
                statusBanner.text = "Saved timetable block \"${tpl.title}\"."

                if (store.isPairedCached) {
                    lifecycleScope.launch {
                        runCatching { NovaApi(secrets).saveTimetableBlock(store.templateToJson(tpl)) }
                            .onSuccess {
                                NovaSyncCoordinator.refreshAll(this@MainActivity, uploadFullHealth = false)
                                renderCurrentTab()
                            }
                    }
                }
            }
            .show()
    }

    private fun showFoodAppPickerDialog() {
        val installed = FoodAppRouter.discoverInstalledFoodApps(this)
        if (installed.isEmpty()) {
            statusBanner.text =
                "No supported food logger app detected (e.g. MyFitnessPal, Cronometer, HealthifyMe, MacroFactor). Install an app connected to Google Health Connect to sync nutrition automatically."
            return
        }
        val labels = installed.map { it.label }.toTypedArray()
        AlertDialog.Builder(this)
            .setTitle("Choose Preferred Food Logger")
            .setItems(labels) { _, which ->
                val chosen = installed[which]
                store.preferredFoodAppPackage = chosen.packageName
                statusBanner.text = "Food logger set to ${chosen.label}."
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun runOperation(action: suspend () -> Unit) {
        if (busy) return
        busy = true
        statusBanner.text = "Working…"
        lifecycleScope.launch {
            try {
                action()
            } catch (error: Exception) {
                statusBanner.text =
                    error.message ?: "Operation failed. Check network and permissions, then retry."
            } finally {
                busy = false
                grantedPermissions = HealthReader(this@MainActivity).getGrantedPermissions()
                renderCurrentTab()
            }
        }
    }

    private fun card(active: Boolean = false): LinearLayout =
        LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(14), dp(12), dp(14), dp(12))
            background =
                roundedBox(
                    if (active) 0xFF162A32.toInt() else 0xFF132026.toInt(),
                    if (active) 0x5514B8A6 else 0xFF1D3038.toInt(),
                    14,
                )
            layoutParams =
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                ).apply { bottomMargin = dp(10) }
        }

    private fun labelView(
        text: String,
        color: Int,
        sizeSp: Float,
        bold: Boolean = false,
        topDp: Int = 0,
    ): TextView =
        TextView(this).apply {
            this.text = text
            textSize = sizeSp
            setTextColor(color)
            if (bold) typeface = Typeface.DEFAULT_BOLD
            if (topDp > 0) setPadding(0, dp(topDp), 0, 0)
        }

    private fun pillButton(
        text: String,
        textColor: Int,
        bgColor: Int,
        onClick: () -> Unit,
    ): TextView =
        TextView(this).apply {
            this.text = text
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(textColor)
            setPadding(dp(10), dp(6), dp(10), dp(6))
            background = roundedBox(bgColor, textColor and 0x55FFFFFF, 10)
            setOnClickListener { onClick() }
        }

    private fun styledInput(hintText: String, value: String, type: Int): EditText =
        EditText(this).apply {
            hint = hintText
            setText(value)
            inputType = type
            setTextColor(0xFFF1F5F9.toInt())
            setHintTextColor(0xFF64748B.toInt())
            setPadding(dp(10), dp(8), dp(10), dp(8))
            background = roundedBox(0xFF0B1215.toInt(), 0xFF1D3038.toInt(), 8)
            layoutParams =
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                ).apply { topMargin = dp(4) }
        }

    private fun roundedBox(fillColor: Int, strokeColor: Int, radiusDp: Int): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(radiusDp).toFloat()
            setColor(fillColor)
            setStroke(dp(1), strokeColor)
        }

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()
}
