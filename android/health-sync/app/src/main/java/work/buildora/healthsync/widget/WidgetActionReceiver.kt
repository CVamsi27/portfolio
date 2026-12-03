package work.buildora.healthsync.widget

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.time.ZoneId
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONObject
import work.buildora.healthsync.DeviceSecrets
import work.buildora.healthsync.FoodAppRouter
import work.buildora.healthsync.NovaApi
import work.buildora.healthsync.NovaSyncCoordinator
import work.buildora.healthsync.WidgetStateStore

class WidgetActionReceiver : BroadcastReceiver() {
    companion object {
        const val ACTION_REFRESH = "work.buildora.healthsync.widget.ACTION_REFRESH"
        const val ACTION_NEXT_QUOTE = "work.buildora.healthsync.widget.ACTION_NEXT_QUOTE"
        const val ACTION_INCREMENT_GOAL = "work.buildora.healthsync.widget.ACTION_INCREMENT_GOAL"
        const val ACTION_OPEN_URL = "work.buildora.healthsync.widget.ACTION_OPEN_URL"
        const val ACTION_OPEN_FOOD_APP = "work.buildora.healthsync.widget.ACTION_OPEN_FOOD_APP"

        const val EXTRA_URL = "extra_url"
    }

    override fun onReceive(context: Context, intent: Intent) {
        val appContext = context.applicationContext
        val store = WidgetStateStore(appContext)
        when (intent.action) {
            ACTION_OPEN_URL -> {
                val url = intent.getStringExtra(EXTRA_URL) ?: "https://personal.buildora.work/hub"
                appContext.startActivity(FoodAppRouter.safeHttpsIntent(url))
            }

            ACTION_OPEN_FOOD_APP -> {
                appContext.startActivity(FoodAppRouter.launchFoodLoggerIntent(appContext))
            }

            ACTION_NEXT_QUOTE -> {
                store.quoteOffset = store.quoteOffset + 1
                WidgetUpdater.updateAll(appContext)
            }

            ACTION_INCREMENT_GOAL -> {
                val model = store.loadResolvedModel(System.currentTimeMillis(), ZoneId.systemDefault())
                store.incrementLocalGoalMetric(model.date, 1)
                WidgetUpdater.updateAll(appContext)

                if (store.isPairedCached) {
                    val pending = goAsync()
                    CoroutineScope(Dispatchers.IO).launch {
                        try {
                            val api = NovaApi(DeviceSecrets(appContext))
                            runCatching {
                                api.postWidgetAction(
                                    JSONObject()
                                        .put("action", "increment_goal_metric")
                                        .put("date", model.date)
                                        .put("delta", 1)
                                )
                            }
                            NovaSyncCoordinator.refreshAll(appContext, uploadFullHealth = false)
                        } finally {
                            pending.finish()
                        }
                    }
                }
            }

            ACTION_REFRESH -> {
                val pending = goAsync()
                CoroutineScope(Dispatchers.IO).launch {
                    try {
                        NovaSyncCoordinator.refreshAll(appContext, uploadFullHealth = false)
                    } finally {
                        pending.finish()
                    }
                }
            }
        }
    }
}
