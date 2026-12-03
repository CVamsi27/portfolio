package work.buildora.healthsync.widget

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import work.buildora.healthsync.NovaRefreshWorker
import work.buildora.healthsync.reminders.ReminderScheduler

class NovaMotivationWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
    ) {
        appWidgetIds.forEach { WidgetUpdater.updateMotivationWidget(context, appWidgetManager, it) }
        NovaRefreshWorker.schedulePeriodic(context)
        ReminderScheduler.scheduleAll(context)
    }

    override fun onEnabled(context: Context) {
        NovaRefreshWorker.schedulePeriodic(context)
        NovaRefreshWorker.enqueueImmediate(context)
        ReminderScheduler.scheduleAll(context)
    }
}
