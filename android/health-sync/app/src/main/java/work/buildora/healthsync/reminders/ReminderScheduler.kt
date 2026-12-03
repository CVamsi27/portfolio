package work.buildora.healthsync.reminders

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import java.time.Instant
import java.time.LocalTime
import java.time.ZoneId
import work.buildora.healthsync.MealSlot
import work.buildora.healthsync.WidgetStateStore

object ReminderScheduler {
    private const val REQ_MEAL_BASE = 5100
    private const val REQ_TIMETABLE = 5200
    private const val REQ_MOTIVATION_AM = 5301
    private const val REQ_MOTIVATION_PM = 5302

    fun scheduleAll(context: Context) {
        val store = WidgetStateStore(context)
        val zone = ZoneId.systemDefault()
        val nowMs = System.currentTimeMillis()
        val model = store.loadResolvedModel(nowMs, zone)
        val alarmManager = context.getSystemService(AlarmManager::class.java) ?: return

        // 1. Meal logging checkpoints (2pm Lunch, 6pm Snacks, 9pm Dinner)
        store.getMealReminderConfigs().forEach { cfg ->
            val pi = mealPendingIntent(context, cfg.slot)
            if (!store.mealRemindersEnabled) {
                alarmManager.cancel(pi)
            } else {
                val triggerAt = nextDailyTrigger(nowMs, zone, cfg.hour, cfg.minute)
                scheduleSafe(alarmManager, triggerAt, pi)
            }
        }

        // 2. Next Timetable Block transition (updates home screen widgets right on time)
        val transitionPi =
            PendingIntent.getBroadcast(
                context,
                REQ_TIMETABLE,
                Intent(context, ReminderReceiver::class.java).apply {
                    action = ReminderReceiver.ACTION_TIMETABLE_TICK
                },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        scheduleSafe(alarmManager, model.timetableState.nextTransitionEpochMs, transitionPi)

        // 3. Morning kickoff (07:00) & Evening reflection (21:30) motivation nudges
        val amPi = motivationPendingIntent(context, REQ_MOTIVATION_AM, "morning")
        val pmPi = motivationPendingIntent(context, REQ_MOTIVATION_PM, "evening")
        if (store.motivationRemindersEnabled) {
            scheduleSafe(alarmManager, nextDailyTrigger(nowMs, zone, 7, 0), amPi)
            scheduleSafe(alarmManager, nextDailyTrigger(nowMs, zone, 21, 30), pmPi)
        } else {
            alarmManager.cancel(amPi)
            alarmManager.cancel(pmPi)
        }
    }

    fun scheduleMealSnooze(context: Context, slot: MealSlot, delayMinutes: Long = 30L) {
        val alarmManager = context.getSystemService(AlarmManager::class.java) ?: return
        val triggerAt = System.currentTimeMillis() + delayMinutes * 60_000L
        val pi =
            PendingIntent.getBroadcast(
                context,
                REQ_MEAL_BASE + 50 + slot.ordinal,
                Intent(context, ReminderReceiver::class.java).apply {
                    action = ReminderReceiver.ACTION_MEAL_REMINDER
                    putExtra(ReminderReceiver.EXTRA_MEAL_SLOT, slot.key)
                    putExtra(ReminderReceiver.EXTRA_IS_SNOOZE, true)
                },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        scheduleSafe(alarmManager, triggerAt, pi)
    }

    private fun mealPendingIntent(context: Context, slot: MealSlot): PendingIntent =
        PendingIntent.getBroadcast(
            context,
            REQ_MEAL_BASE + slot.ordinal,
            Intent(context, ReminderReceiver::class.java).apply {
                action = ReminderReceiver.ACTION_MEAL_REMINDER
                putExtra(ReminderReceiver.EXTRA_MEAL_SLOT, slot.key)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    private fun motivationPendingIntent(context: Context, reqCode: Int, window: String): PendingIntent =
        PendingIntent.getBroadcast(
            context,
            reqCode,
            Intent(context, ReminderReceiver::class.java).apply {
                action = ReminderReceiver.ACTION_MOTIVATION_NUDGE
                putExtra("window", window)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    private fun nextDailyTrigger(nowMs: Long, zone: ZoneId, hour: Int, minute: Int): Long {
        val nowZoned = Instant.ofEpochMilli(nowMs).atZone(zone)
        var target = nowZoned.toLocalDate().atTime(LocalTime.of(hour, minute)).atZone(zone)
        if (!target.toInstant().isAfter(Instant.ofEpochMilli(nowMs + 5_000L))) {
            target = target.plusDays(1)
        }
        return target.toInstant().toEpochMilli()
    }

    private fun scheduleSafe(alarmManager: AlarmManager, triggerAtMs: Long, pi: PendingIntent) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms()) {
            alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
        } else {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
        }
    }
}
