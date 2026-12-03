package work.buildora.healthsync

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

class NovaRefreshWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        NovaSyncCoordinator.refreshAll(applicationContext, uploadFullHealth = false)
        return Result.success()
    }

    companion object {
        private const val PERIODIC_NAME = "nova_widget_periodic_refresh"

        fun schedulePeriodic(context: Context) {
            val request =
                PeriodicWorkRequestBuilder<NovaRefreshWorker>(15, TimeUnit.MINUTES)
                    .setConstraints(
                        Constraints.Builder()
                            .setRequiredNetworkType(NetworkType.NOT_REQUIRED)
                            .build()
                    )
                    .build()
            WorkManager.getInstance(context)
                .enqueueUniquePeriodicWork(
                    PERIODIC_NAME,
                    ExistingPeriodicWorkPolicy.KEEP,
                    request,
                )
        }

        fun enqueueImmediate(context: Context) {
            val request = OneTimeWorkRequestBuilder<NovaRefreshWorker>().build()
            WorkManager.getInstance(context).enqueue(request)
        }
    }
}
