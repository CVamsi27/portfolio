package work.buildora.healthsync.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import java.text.NumberFormat
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import work.buildora.healthsync.MainActivity
import work.buildora.healthsync.MealCheckStatus
import work.buildora.healthsync.MealLogSummary
import work.buildora.healthsync.MealSlot
import work.buildora.healthsync.MotivationEngine
import work.buildora.healthsync.NovaDashboardModel
import work.buildora.healthsync.R
import work.buildora.healthsync.WidgetStateStore

object WidgetUpdater {
    private val numberFormat = NumberFormat.getIntegerInstance(Locale.US)

    fun updateAll(context: Context) {
        val manager = AppWidgetManager.getInstance(context)
        val model =
            WidgetStateStore(context)
                .loadResolvedModel(System.currentTimeMillis(), ZoneId.systemDefault())

        val commandIds =
            manager.getAppWidgetIds(ComponentName(context, NovaCommandWidgetProvider::class.java))
        commandIds.forEach { updateCommandWidget(context, manager, it, model) }

        val timetableIds =
            manager.getAppWidgetIds(ComponentName(context, NovaTimetableWidgetProvider::class.java))
        timetableIds.forEach { updateTimetableWidget(context, manager, it, model) }

        val healthIds =
            manager.getAppWidgetIds(ComponentName(context, NovaHealthWidgetProvider::class.java))
        healthIds.forEach { updateHealthWidget(context, manager, it, model) }

        val motivationIds =
            manager.getAppWidgetIds(ComponentName(context, NovaMotivationWidgetProvider::class.java))
        motivationIds.forEach { updateMotivationWidget(context, manager, it, model) }
    }

    fun updateCommandWidget(
        context: Context,
        manager: AppWidgetManager,
        widgetId: Int,
        model: NovaDashboardModel? = null,
    ) {
        val m =
            model
                ?: WidgetStateStore(context)
                    .loadResolvedModel(System.currentTimeMillis(), ZoneId.systemDefault())
        val rv = RemoteViews(context.packageName, R.layout.widget_command_center)

        val dateNice =
            runCatching {
                LocalDate.parse(m.date).format(DateTimeFormatter.ofPattern("EEE, MMM d"))
            }.getOrDefault(m.date)
        rv.setTextViewText(R.id.cmd_date, "$dateNice · ${m.lastSyncedLabel}")
        rv.setTextViewText(R.id.cmd_streak, "${m.streakDays}d streak")

        // Active / Next timetable hero
        val active = m.timetableState.activeBlock
        val hero = active ?: m.timetableState.nextBlock
        if (active != null) {
            rv.setTextViewText(R.id.cmd_now_badge, "NOW · ${m.timetableState.minutesRemaining}m left")
            rv.setTextViewText(R.id.cmd_now_time, "${active.startLocal}–${active.endLocal}")
            rv.setTextViewText(R.id.cmd_now_title, active.title)
            rv.setTextViewText(R.id.cmd_now_sub, active.subtitle)
            rv.setProgressBar(R.id.cmd_now_progress, 100, m.timetableState.progressPercent, false)
        } else if (hero != null) {
            rv.setTextViewText(R.id.cmd_now_badge, "NEXT in ${m.timetableState.minutesUntilNext}m")
            rv.setTextViewText(R.id.cmd_now_time, "${hero.startLocal}–${hero.endLocal}")
            rv.setTextViewText(R.id.cmd_now_title, hero.title)
            rv.setTextViewText(R.id.cmd_now_sub, hero.subtitle)
            rv.setProgressBar(R.id.cmd_now_progress, 100, 0, false)
        } else {
            rv.setTextViewText(R.id.cmd_now_badge, "DONE")
            rv.setTextViewText(R.id.cmd_now_time, m.date)
            rv.setTextViewText(R.id.cmd_now_title, "Day blocks complete")
            rv.setTextViewText(R.id.cmd_now_sub, "Rest & protect tomorrow's 07:00 start")
            rv.setProgressBar(R.id.cmd_now_progress, 100, 100, false)
        }

        val heroUrl = hero?.url ?: "https://personal.buildora.work/hub?date=${m.date}"
        rv.setOnClickPendingIntent(
            R.id.cmd_now_open_btn,
            openUrlPendingIntent(context, 1000 + widgetId, heroUrl),
        )

        // Steps & Calories
        val stepPct = min(100, ((m.steps.toDouble() / max(1, m.stepGoal)) * 100.0).toInt())
        rv.setTextViewText(
            R.id.cmd_steps_val,
            "Steps ${numberFormat.format(m.steps)} / ${m.stepGoal / 1000}k",
        )
        rv.setProgressBar(R.id.cmd_steps_bar, 100, stepPct, false)

        val cal = m.calorieBudgetState
        rv.setTextViewText(
            R.id.cmd_cal_val,
            "${numberFormat.format(cal.consumedKcal)} / ${numberFormat.format(cal.effectiveBudgetKcal)} kcal",
        )
        if (cal.isOverBudget) {
            rv.setTextViewText(R.id.cmd_cal_rem, "${abs(cal.remainingKcal)} over")
            rv.setTextColor(R.id.cmd_cal_rem, 0xFFEF4444.toInt())
            rv.setViewVisibility(R.id.cmd_cal_bar, View.GONE)
            rv.setViewVisibility(R.id.cmd_cal_bar_over, View.VISIBLE)
        } else {
            rv.setTextViewText(R.id.cmd_cal_rem, "${numberFormat.format(cal.remainingKcal)} left")
            rv.setTextColor(R.id.cmd_cal_rem, 0xFF94A3B8.toInt())
            rv.setViewVisibility(R.id.cmd_cal_bar, View.VISIBLE)
            rv.setViewVisibility(R.id.cmd_cal_bar_over, View.GONE)
            rv.setProgressBar(R.id.cmd_cal_bar, 100, cal.progressPercent, false)
        }

        // Meal pills
        bindMealPill(context, rv, R.id.cmd_meal_lunch, cal.meals.find { it.slot == MealSlot.LUNCH }, 1100 + widgetId)
        bindMealPill(context, rv, R.id.cmd_meal_snack, cal.meals.find { it.slot == MealSlot.SNACK }, 1200 + widgetId)
        bindMealPill(context, rv, R.id.cmd_meal_dinner, cal.meals.find { it.slot == MealSlot.DINNER }, 1300 + widgetId)

        // Goal & Motivation footer
        rv.setTextViewText(
            R.id.cmd_goal_text,
            "${m.dailyMetricLabel}: ${m.dailyMetricToday}/${m.dailyMetricTarget} · ${m.goalTitle}",
        )
        rv.setTextViewText(R.id.cmd_quote_text, "“${m.quote}”")

        // ListView
        val listIntent =
            Intent(context, NovaWidgetListService::class.java).apply {
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                putExtra(NovaWidgetListService.EXTRA_MODE, NovaWidgetListService.MODE_COMMAND)
                data = Uri.parse("nova://widget/command/$widgetId")
            }
        rv.setRemoteAdapter(R.id.widget_list, listIntent)
        rv.setEmptyView(R.id.widget_list, R.id.widget_empty)
        rv.setPendingIntentTemplate(R.id.widget_list, listTemplatePendingIntent(context, 1400 + widgetId))

        // Interactive actions
        rv.setOnClickPendingIntent(R.id.cmd_sync_btn, actionPendingIntent(context, 1500 + widgetId, WidgetActionReceiver.ACTION_REFRESH))
        rv.setOnClickPendingIntent(R.id.cmd_goal_plus_btn, actionPendingIntent(context, 1600 + widgetId, WidgetActionReceiver.ACTION_INCREMENT_GOAL))
        rv.setOnClickPendingIntent(R.id.cmd_quote_next_btn, actionPendingIntent(context, 1700 + widgetId, WidgetActionReceiver.ACTION_NEXT_QUOTE))
        rv.setOnClickPendingIntent(R.id.cmd_date, openAppPendingIntent(context, 1800 + widgetId, MainActivity.TAB_TODAY))

        manager.updateAppWidget(widgetId, rv)
        manager.notifyAppWidgetViewDataChanged(widgetId, R.id.widget_list)
    }

    fun updateTimetableWidget(
        context: Context,
        manager: AppWidgetManager,
        widgetId: Int,
        model: NovaDashboardModel? = null,
    ) {
        val m =
            model
                ?: WidgetStateStore(context)
                    .loadResolvedModel(System.currentTimeMillis(), ZoneId.systemDefault())
        val rv = RemoteViews(context.packageName, R.layout.widget_timetable)

        val dateNice =
            runCatching {
                LocalDate.parse(m.date).format(DateTimeFormatter.ofPattern("EEE, MMM d"))
            }.getOrDefault(m.date)
        rv.setTextViewText(R.id.tt_date, "$dateNice · ${m.lastSyncedLabel}")

        val active = m.timetableState.activeBlock
        val hero = active ?: m.timetableState.nextBlock
        if (active != null) {
            rv.setTextViewText(R.id.tt_now_badge, "NOW · ${m.timetableState.minutesRemaining}m left")
            rv.setTextViewText(R.id.tt_now_time, "${active.startLocal}–${active.endLocal}")
            rv.setTextViewText(R.id.tt_now_title, active.title)
            rv.setTextViewText(R.id.tt_now_sub, active.subtitle)
            rv.setProgressBar(R.id.tt_now_progress, 100, m.timetableState.progressPercent, false)
        } else if (hero != null) {
            rv.setTextViewText(R.id.tt_now_badge, "NEXT in ${m.timetableState.minutesUntilNext}m")
            rv.setTextViewText(R.id.tt_now_time, "${hero.startLocal}–${hero.endLocal}")
            rv.setTextViewText(R.id.tt_now_title, hero.title)
            rv.setTextViewText(R.id.tt_now_sub, hero.subtitle)
            rv.setProgressBar(R.id.tt_now_progress, 100, 0, false)
        } else {
            rv.setTextViewText(R.id.tt_now_badge, "DONE")
            rv.setTextViewText(R.id.tt_now_time, m.date)
            rv.setTextViewText(R.id.tt_now_title, "All blocks completed")
            rv.setTextViewText(R.id.tt_now_sub, "Tap below for tomorrow or quick links")
            rv.setProgressBar(R.id.tt_now_progress, 100, 100, false)
        }

        val heroUrl = hero?.url ?: "https://personal.buildora.work/hub?date=${m.date}"
        rv.setOnClickPendingIntent(
            R.id.tt_now_open_btn,
            openUrlPendingIntent(context, 2000 + widgetId, heroUrl),
        )

        val listIntent =
            Intent(context, NovaWidgetListService::class.java).apply {
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                putExtra(NovaWidgetListService.EXTRA_MODE, NovaWidgetListService.MODE_TIMETABLE)
                data = Uri.parse("nova://widget/timetable/$widgetId")
            }
        rv.setRemoteAdapter(R.id.widget_list, listIntent)
        rv.setEmptyView(R.id.widget_list, R.id.widget_empty)
        rv.setPendingIntentTemplate(R.id.widget_list, listTemplatePendingIntent(context, 2100 + widgetId))

        rv.setOnClickPendingIntent(R.id.tt_sync_btn, actionPendingIntent(context, 2200 + widgetId, WidgetActionReceiver.ACTION_REFRESH))
        rv.setOnClickPendingIntent(R.id.tt_date, openAppPendingIntent(context, 2300 + widgetId, MainActivity.TAB_SCHEDULE))

        manager.updateAppWidget(widgetId, rv)
        manager.notifyAppWidgetViewDataChanged(widgetId, R.id.widget_list)
    }

    fun updateHealthWidget(
        context: Context,
        manager: AppWidgetManager,
        widgetId: Int,
        model: NovaDashboardModel? = null,
    ) {
        val m =
            model
                ?: WidgetStateStore(context)
                    .loadResolvedModel(System.currentTimeMillis(), ZoneId.systemDefault())
        val rv = RemoteViews(context.packageName, R.layout.widget_health)

        val cal = m.calorieBudgetState
        val statusTag =
            when {
                m.backgroundBlocked -> "Tap ↻ Sync"
                cal.urgentMeal != null -> "Log ${cal.urgentMeal.label}!"
                else -> "Synced ${m.lastSyncedLabel}"
            }
        rv.setTextViewText(R.id.hl_header_meta, statusTag)

        val stepPct = min(100, ((m.steps.toDouble() / max(1, m.stepGoal)) * 100.0).toInt())
        rv.setTextViewText(
            R.id.hl_steps_val,
            "Steps: ${numberFormat.format(m.steps)} / ${numberFormat.format(m.stepGoal)}",
        )
        rv.setProgressBar(R.id.hl_steps_bar, 100, stepPct, false)

        rv.setTextViewText(
            R.id.hl_cal_val,
            "Food: ${numberFormat.format(cal.consumedKcal)} / ${numberFormat.format(cal.effectiveBudgetKcal)} kcal",
        )
        if (cal.isOverBudget) {
            rv.setTextViewText(R.id.hl_cal_rem, "${abs(cal.remainingKcal)} over")
            rv.setTextColor(R.id.hl_cal_rem, 0xFFEF4444.toInt())
            rv.setViewVisibility(R.id.hl_cal_bar, View.GONE)
            rv.setViewVisibility(R.id.hl_cal_bar_over, View.VISIBLE)
        } else {
            rv.setTextViewText(R.id.hl_cal_rem, "${numberFormat.format(cal.remainingKcal)} left")
            rv.setTextColor(R.id.hl_cal_rem, 0xFF10B981.toInt())
            rv.setViewVisibility(R.id.hl_cal_bar, View.VISIBLE)
            rv.setViewVisibility(R.id.hl_cal_bar_over, View.GONE)
            rv.setProgressBar(R.id.hl_cal_bar, 100, cal.progressPercent, false)
        }

        val sleepLabel =
            m.sleepMinutes?.let { "${it / 60}h ${it % 60}m" } ?: "—"
        rv.setTextViewText(R.id.hl_sleep, "Sleep $sleepLabel")
        rv.setTextViewText(R.id.hl_active, "Burn ${m.activeCalories} kcal")
        val wtLabel = m.weightKg?.let { String.format(Locale.US, "%.1f kg", it) } ?: "—"
        rv.setTextViewText(R.id.hl_weight, "Wt $wtLabel")

        bindMealPill(context, rv, R.id.hl_meal_lunch, cal.meals.find { it.slot == MealSlot.LUNCH }, 3100 + widgetId)
        bindMealPill(context, rv, R.id.hl_meal_snack, cal.meals.find { it.slot == MealSlot.SNACK }, 3200 + widgetId)
        bindMealPill(context, rv, R.id.hl_meal_dinner, cal.meals.find { it.slot == MealSlot.DINNER }, 3300 + widgetId)

        rv.setOnClickPendingIntent(R.id.hl_sync_btn, actionPendingIntent(context, 3400 + widgetId, WidgetActionReceiver.ACTION_REFRESH))
        rv.setOnClickPendingIntent(R.id.hl_log_food_btn, actionPendingIntent(context, 3500 + widgetId, WidgetActionReceiver.ACTION_OPEN_FOOD_APP))
        rv.setOnClickPendingIntent(R.id.hl_root, openAppPendingIntent(context, 3600 + widgetId, MainActivity.TAB_HEALTH))

        manager.updateAppWidget(widgetId, rv)
    }

    fun updateMotivationWidget(
        context: Context,
        manager: AppWidgetManager,
        widgetId: Int,
        model: NovaDashboardModel? = null,
    ) {
        val m =
            model
                ?: WidgetStateStore(context)
                    .loadResolvedModel(System.currentTimeMillis(), ZoneId.systemDefault())
        val rv = RemoteViews(context.packageName, R.layout.widget_motivation)

        rv.setTextViewText(R.id.mot_goal_title, m.goalTitle)
        rv.setTextViewText(R.id.mot_streak_badge, MotivationEngine.formatStreakLabel(m.streakDays))
        rv.setTextViewText(R.id.mot_metric_label, m.dailyMetricLabel)
        rv.setTextViewText(R.id.mot_metric_count, "${m.dailyMetricToday} / ${m.dailyMetricTarget} today")

        val pct =
            if (m.milestonesTotal > 0) ((m.milestonesDone.toDouble() / m.milestonesTotal) * 100.0).toInt()
            else MotivationEngine.goalProgressPercent(m.dailyMetricToday, m.dailyMetricTarget)
        rv.setProgressBar(R.id.mot_milestone_bar, 100, pct, false)

        val msText =
            if (m.nextMilestone != null) "Next (${m.milestonesDone}/${m.milestonesTotal}): ${m.nextMilestone}"
            else m.goalWhy
        rv.setTextViewText(R.id.mot_milestone_next, msText)
        rv.setTextViewText(R.id.mot_quote_text, "“${m.quote}”")

        rv.setOnClickPendingIntent(R.id.mot_metric_plus_btn, actionPendingIntent(context, 4100 + widgetId, WidgetActionReceiver.ACTION_INCREMENT_GOAL))
        rv.setOnClickPendingIntent(R.id.mot_quote_next_btn, actionPendingIntent(context, 4200 + widgetId, WidgetActionReceiver.ACTION_NEXT_QUOTE))
        rv.setOnClickPendingIntent(R.id.mot_open_goals_btn, openAppPendingIntent(context, 4300 + widgetId, MainActivity.TAB_GOALS))
        rv.setOnClickPendingIntent(R.id.mot_root, openAppPendingIntent(context, 4400 + widgetId, MainActivity.TAB_GOALS))

        manager.updateAppWidget(widgetId, rv)
    }

    private fun bindMealPill(
        context: Context,
        rv: RemoteViews,
        viewId: Int,
        meal: MealLogSummary?,
        reqCode: Int,
    ) {
        if (meal == null) return
        val prefix =
            when (meal.slot) {
                MealSlot.LUNCH -> "2p"
                MealSlot.SNACK -> "6p"
                MealSlot.DINNER -> "9p"
                MealSlot.BREAKFAST -> "AM"
            }
        val (text, bgRes, textColor) =
            when (meal.status) {
                MealCheckStatus.LOGGED ->
                    Triple("✓ $prefix ${meal.label}", R.drawable.bg_pill_emerald, 0xFF10B981.toInt())
                MealCheckStatus.DUE_NOW ->
                    Triple("! Log ${meal.label}", R.drawable.bg_pill_amber, 0xFFF59E0B.toInt())
                MealCheckStatus.DISMISSED ->
                    Triple("– $prefix ${meal.label}", R.drawable.bg_pill_muted, 0xFF64748B.toInt())
                MealCheckStatus.UPCOMING ->
                    Triple("$prefix ${meal.label}", R.drawable.bg_pill_muted, 0xFF94A3B8.toInt())
            }
        rv.setTextViewText(viewId, text)
        rv.setInt(viewId, "setBackgroundResource", bgRes)
        rv.setTextColor(viewId, textColor)
        rv.setOnClickPendingIntent(
            viewId,
            actionPendingIntent(context, reqCode, WidgetActionReceiver.ACTION_OPEN_FOOD_APP),
        )
    }

    private fun actionPendingIntent(context: Context, reqCode: Int, action: String): PendingIntent =
        PendingIntent.getBroadcast(
            context,
            reqCode,
            Intent(context, WidgetActionReceiver::class.java).apply { this.action = action },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    private fun openUrlPendingIntent(context: Context, reqCode: Int, url: String): PendingIntent =
        PendingIntent.getBroadcast(
            context,
            reqCode,
            Intent(context, WidgetActionReceiver::class.java).apply {
                action = WidgetActionReceiver.ACTION_OPEN_URL
                putExtra(WidgetActionReceiver.EXTRA_URL, url)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    private fun listTemplatePendingIntent(context: Context, reqCode: Int): PendingIntent =
        PendingIntent.getBroadcast(
            context,
            reqCode,
            Intent(context, WidgetActionReceiver::class.java).apply {
                action = WidgetActionReceiver.ACTION_OPEN_URL
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE,
        )

    private fun openAppPendingIntent(context: Context, reqCode: Int, tab: Int): PendingIntent =
        PendingIntent.getActivity(
            context,
            reqCode,
            Intent(context, MainActivity::class.java)
                .putExtra(MainActivity.EXTRA_TAB, tab)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
}
