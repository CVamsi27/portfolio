package work.buildora.healthsync.reminders

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import work.buildora.healthsync.NovaRefreshWorker
import work.buildora.healthsync.widget.WidgetUpdater

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (
            action in
                setOf(
                    Intent.ACTION_BOOT_COMPLETED,
                    Intent.ACTION_TIME_CHANGED,
                    Intent.ACTION_TIMEZONE_CHANGED,
                    Intent.ACTION_MY_PACKAGE_REPLACED,
                )
        ) {
            NotificationHelper.ensureChannels(context)
            NovaRefreshWorker.schedulePeriodic(context)
            ReminderScheduler.scheduleAll(context)
            WidgetUpdater.updateAll(context)
        }
    }
}
