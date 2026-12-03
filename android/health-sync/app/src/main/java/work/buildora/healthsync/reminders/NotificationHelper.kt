package work.buildora.healthsync.reminders

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import work.buildora.healthsync.FoodAppRouter
import work.buildora.healthsync.MainActivity
import work.buildora.healthsync.MealSlot
import work.buildora.healthsync.R
import work.buildora.healthsync.TimetableBlock

object NotificationHelper {
    const val CHANNEL_MEALS = "nova_meal_reminders"
    const val CHANNEL_TIMETABLE = "nova_timetable_alerts"
    const val CHANNEL_MOTIVATION = "nova_motivation_nudges"

    private const val ID_MEAL_BASE = 4100
    private const val ID_TIMETABLE = 4200
    private const val ID_MOTIVATION = 4300

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        manager.createNotificationChannel(
            NotificationChannel(
                CHANNEL_MEALS,
                "Meal Logging Reminders (2pm / 6pm / 9pm)",
                NotificationManager.IMPORTANCE_HIGH,
            ).apply {
                description = "Alerts when Health Connect has no meal logged at 2pm Lunch, 6pm Snacks, or 9pm Dinner."
            }
        )
        manager.createNotificationChannel(
            NotificationChannel(
                CHANNEL_TIMETABLE,
                "Timetable Block Transitions",
                NotificationManager.IMPORTANCE_DEFAULT,
            ).apply {
                description = "Live notifications when a scheduled timetable block begins."
            }
        )
        manager.createNotificationChannel(
            NotificationChannel(
                CHANNEL_MOTIVATION,
                "Goals & Motivation Boosts",
                NotificationManager.IMPORTANCE_DEFAULT,
            ).apply {
                description = "Daily goal check-ins and motivation nudges."
            }
        )
    }

    fun hasNotificationPermission(context: Context): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED

    fun showMealReminder(
        context: Context,
        slot: MealSlot,
        mealLabel: String,
        consumedKcal: Int,
        budgetKcal: Int,
        remainingKcal: Int,
    ) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context)
        val notifId = ID_MEAL_BASE + slot.ordinal

        val openFoodPi =
            PendingIntent.getActivity(
                context,
                notifId * 10 + 1,
                FoodAppRouter.launchFoodLoggerIntent(context),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )

        val snoozeIntent =
            Intent(context, ReminderReceiver::class.java).apply {
                action = ReminderReceiver.ACTION_SNOOZE_MEAL
                putExtra(ReminderReceiver.EXTRA_MEAL_SLOT, slot.key)
                putExtra(ReminderReceiver.EXTRA_NOTIF_ID, notifId)
            }
        val snoozePi =
            PendingIntent.getBroadcast(
                context,
                notifId * 10 + 2,
                snoozeIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )

        val dismissIntent =
            Intent(context, ReminderReceiver::class.java).apply {
                action = ReminderReceiver.ACTION_DISMISS_MEAL
                putExtra(ReminderReceiver.EXTRA_MEAL_SLOT, slot.key)
                putExtra(ReminderReceiver.EXTRA_NOTIF_ID, notifId)
            }
        val dismissPi =
            PendingIntent.getBroadcast(
                context,
                notifId * 10 + 3,
                dismissIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )

        val contentIntent =
            PendingIntent.getActivity(
                context,
                notifId * 10 + 4,
                Intent(context, MainActivity::class.java)
                    .putExtra(MainActivity.EXTRA_TAB, MainActivity.TAB_HEALTH)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )

        val title =
            if (remainingKcal >= 0) "Log $mealLabel · $remainingKcal kcal left"
            else "Log $mealLabel · ${-remainingKcal} kcal over budget"
        val body =
            "Health Connect shows no $mealLabel logged yet ($consumedKcal / $budgetKcal kcal today). Tap to log food."

        val builder =
            NotificationCompat.Builder(context, CHANNEL_MEALS)
                .setSmallIcon(R.drawable.ic_nova_stat)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(contentIntent)
                .addAction(0, "Log Food", openFoodPi)
                .addAction(0, "Snooze 30m", snoozePi)
                .addAction(0, "Skip Today", dismissPi)

        notifySafe(context, notifId, builder.build())
    }

    fun showTimetableTransition(context: Context, block: TimetableBlock) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context)
        val openLinkPi =
            PendingIntent.getActivity(
                context,
                ID_TIMETABLE + 1,
                FoodAppRouter.safeHttpsIntent(block.url),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        val openAppPi =
            PendingIntent.getActivity(
                context,
                ID_TIMETABLE + 2,
                Intent(context, MainActivity::class.java)
                    .putExtra(MainActivity.EXTRA_TAB, MainActivity.TAB_SCHEDULE)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        val body = "${block.startLocal}–${block.endLocal} · ${block.subtitle}"
        val builder =
            NotificationCompat.Builder(context, CHANNEL_TIMETABLE)
                .setSmallIcon(R.drawable.ic_nova_stat)
                .setContentTitle("Now: ${block.title}")
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(openAppPi)
                .addAction(0, "Open Link", openLinkPi)

        notifySafe(context, ID_TIMETABLE, builder.build())
    }

    fun showMotivationNudge(
        context: Context,
        goalTitle: String,
        quote: String,
        streakLabel: String,
    ) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context)
        val openAppPi =
            PendingIntent.getActivity(
                context,
                ID_MOTIVATION,
                Intent(context, MainActivity::class.java)
                    .putExtra(MainActivity.EXTRA_TAB, MainActivity.TAB_GOALS)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        val builder =
            NotificationCompat.Builder(context, CHANNEL_MOTIVATION)
                .setSmallIcon(R.drawable.ic_nova_stat)
                .setContentTitle("$goalTitle · $streakLabel")
                .setContentText(quote)
                .setStyle(NotificationCompat.BigTextStyle().bigText(quote))
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(openAppPi)

        notifySafe(context, ID_MOTIVATION, builder.build())
    }

    private fun notifySafe(
        context: Context,
        notifId: Int,
        notification: android.app.Notification,
    ) {
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS,
                ) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        try {
            NotificationManagerCompat.from(context).notify(notifId, notification)
        } catch (_: SecurityException) {
            // Permission revoked between check and notify.
        }
    }

    fun cancel(context: Context, notifId: Int) {
        runCatching { NotificationManagerCompat.from(context).cancel(notifId) }
    }
}
