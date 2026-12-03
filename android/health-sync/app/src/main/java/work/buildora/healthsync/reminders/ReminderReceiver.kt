package work.buildora.healthsync.reminders

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.time.ZoneId
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import work.buildora.healthsync.HealthReader
import work.buildora.healthsync.MealCheckStatus
import work.buildora.healthsync.MealSlot
import work.buildora.healthsync.MotivationEngine
import work.buildora.healthsync.NovaSyncCoordinator
import work.buildora.healthsync.WidgetStateStore
import work.buildora.healthsync.widget.WidgetUpdater

class ReminderReceiver : BroadcastReceiver() {
    companion object {
        const val ACTION_MEAL_REMINDER = "work.buildora.healthsync.ACTION_MEAL_REMINDER"
        const val ACTION_TIMETABLE_TICK = "work.buildora.healthsync.ACTION_TIMETABLE_TICK"
        const val ACTION_MOTIVATION_NUDGE = "work.buildora.healthsync.ACTION_MOTIVATION_NUDGE"
        const val ACTION_SNOOZE_MEAL = "work.buildora.healthsync.ACTION_SNOOZE_MEAL"
        const val ACTION_DISMISS_MEAL = "work.buildora.healthsync.ACTION_DISMISS_MEAL"

        const val EXTRA_MEAL_SLOT = "meal_slot"
        const val EXTRA_NOTIF_ID = "notif_id"
        const val EXTRA_IS_SNOOZE = "is_snooze"
    }

    override fun onReceive(context: Context, intent: Intent) {
        val pending = goAsync()
        val appContext = context.applicationContext
        CoroutineScope(Dispatchers.IO).launch {
            try {
                handleIntent(appContext, intent)
            } finally {
                pending.finish()
            }
        }
    }

    private suspend fun handleIntent(context: Context, intent: Intent) {
        val store = WidgetStateStore(context)
        val zone = ZoneId.systemDefault()
        when (intent.action) {
            ACTION_MEAL_REMINDER -> {
                val slotKey = intent.getStringExtra(EXTRA_MEAL_SLOT)
                val slot = MealSlot.entries.firstOrNull { it.key == slotKey } ?: MealSlot.LUNCH
                val isSnooze = intent.getBooleanExtra(EXTRA_IS_SNOOZE, false)

                runCatching { HealthReader(context).readTodaySummary() }
                    .onSuccess { if (!it.backgroundBlocked) store.saveTodayHealthSnapshot(it) }

                val model = store.loadResolvedModel(System.currentTimeMillis(), zone)
                val mealState = model.calorieBudgetState.meals.firstOrNull { it.slot == slot }
                if (
                    store.mealRemindersEnabled &&
                        mealState != null &&
                        mealState.status != MealCheckStatus.LOGGED &&
                        mealState.status != MealCheckStatus.DISMISSED &&
                        (isSnooze || mealState.status == MealCheckStatus.DUE_NOW)
                ) {
                    NotificationHelper.showMealReminder(
                        context = context,
                        slot = slot,
                        mealLabel = mealState.label,
                        consumedKcal = model.calorieBudgetState.consumedKcal,
                        budgetKcal = model.calorieBudgetState.effectiveBudgetKcal,
                        remainingKcal = model.calorieBudgetState.remainingKcal,
                    )
                }
                WidgetUpdater.updateAll(context)
                ReminderScheduler.scheduleAll(context)
            }

            ACTION_TIMETABLE_TICK -> {
                runCatching { NovaSyncCoordinator.refreshAll(context, uploadFullHealth = false) }
                val model = store.loadResolvedModel(System.currentTimeMillis(), zone)
                val active = model.timetableState.activeBlock
                if (
                    store.timetableAlertsEnabled &&
                        active != null &&
                        active.kind !in setOf("free", "sleep") &&
                        System.currentTimeMillis() - active.startAtMs in 0..180_000L
                ) {
                    NotificationHelper.showTimetableTransition(context, active)
                }
                WidgetUpdater.updateAll(context)
                ReminderScheduler.scheduleAll(context)
            }

            ACTION_MOTIVATION_NUDGE -> {
                runCatching { NovaSyncCoordinator.refreshAll(context, uploadFullHealth = false) }
                val model = store.loadResolvedModel(System.currentTimeMillis(), zone)
                if (store.motivationRemindersEnabled) {
                    NotificationHelper.showMotivationNudge(
                        context = context,
                        goalTitle = model.goalTitle,
                        quote = model.quote,
                        streakLabel = MotivationEngine.formatStreakLabel(model.streakDays),
                    )
                }
                WidgetUpdater.updateAll(context)
                ReminderScheduler.scheduleAll(context)
            }

            ACTION_SNOOZE_MEAL -> {
                val notifId = intent.getIntExtra(EXTRA_NOTIF_ID, -1)
                if (notifId >= 0) NotificationHelper.cancel(context, notifId)
                val slotKey = intent.getStringExtra(EXTRA_MEAL_SLOT)
                val slot = MealSlot.entries.firstOrNull { it.key == slotKey } ?: return
                ReminderScheduler.scheduleMealSnooze(context, slot, 30L)
            }

            ACTION_DISMISS_MEAL -> {
                val notifId = intent.getIntExtra(EXTRA_NOTIF_ID, -1)
                if (notifId >= 0) NotificationHelper.cancel(context, notifId)
                val slotKey = intent.getStringExtra(EXTRA_MEAL_SLOT)
                val slot = MealSlot.entries.firstOrNull { it.key == slotKey } ?: return
                val model = store.loadResolvedModel(System.currentTimeMillis(), zone)
                store.dismissMealForDate(model.date, slot)
                WidgetUpdater.updateAll(context)
            }
        }
    }
}
