package work.buildora.healthsync

import android.content.Context
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import work.buildora.healthsync.reminders.ReminderScheduler
import work.buildora.healthsync.widget.WidgetUpdater

data class SyncSummary(
    val healthRecordsUploaded: Int,
    val nutritionSkippedNote: String?,
    val widgetRefreshed: Boolean,
    val todayReadOk: Boolean,
    val error: String?,
)

object NovaSyncCoordinator {
    private fun identity(record: JSONObject) =
        recordIdentity(record.getString("type"), record.getString("source"), record.getString("id"))

    suspend fun refreshAll(
        context: Context,
        uploadFullHealth: Boolean = false,
    ): SyncSummary =
        withContext(Dispatchers.IO) {
            val appContext = context.applicationContext
            val store = WidgetStateStore(appContext)
            val secrets = DeviceSecrets(appContext)
            val api = NovaApi(secrets)
            val zone = ZoneId.systemDefault()
            val today = LocalDate.now(zone).toString()

            var todayReadOk = false
            runCatching { HealthReader(appContext).readTodaySummary() }
                .onSuccess { snap ->
                    if (!snap.backgroundBlocked) {
                        store.saveTodayHealthSnapshot(snap)
                        todayReadOk = true
                    } else {
                        // Preserve any cached vitals from earlier foreground reads, while noting block
                        val prev = store.getTodayHealthSnapshot(today)
                        if (prev != null) {
                            store.saveTodayHealthSnapshot(prev.copy(backgroundBlocked = true))
                        } else {
                            store.saveTodayHealthSnapshot(snap)
                        }
                    }
                }

            var paired = store.isPairedCached
            val statusResult = runCatching { api.call("status") }
            statusResult.onSuccess { resp ->
                paired = resp.optBoolean("paired", false)
                store.isPairedCached = paired
            }.onFailure { err ->
                if (err is ApiStatusException && err.status in setOf(401, 403, 409)) {
                    paired = false
                    store.isPairedCached = false
                }
            }

            var uploaded = 0
            var nutritionNote: String? = null
            var widgetRefreshed = false
            var fatalError: String? = null

            if (uploadFullHealth) {
                try {
                    check(paired) {
                        "Approve pairing in NOVA Health → Connections before syncing."
                    }
                    val syncPrefs = appContext.getSharedPreferences("sync", Context.MODE_PRIVATE)
                    val current = HealthReader(appContext).read()
                    val old = JSONArray(syncPrefs.getString("previousRecords", "[]"))
                    val ids = current.map { identity(it) }.toSet()
                    val since = Instant.now().minusSeconds(28 * 86400L)
                    val tombstones = mutableListOf<JSONObject>()
                    for (index in 0 until old.length()) {
                        val row = old.getJSONObject(index)
                        if (identity(row) !in ids && Instant.parse(row.getString("measuredAt")) >= since) {
                            tombstones +=
                                JSONObject(row.toString())
                                    .put("deleted", true)
                                    .put("updatedAt", System.currentTimeMillis())
                        }
                    }
                    val all = current + tombstones
                    val coreRecords = all.filter { it.optString("type") != "calories_consumed" }
                    val nutritionRecords = all.filter { it.optString("type") == "calories_consumed" }

                    for (chunk in syncChunks(coreRecords) { it.toString().toByteArray(Charsets.UTF_8).size }) {
                        val result = api.call("sync", JSONObject().put("records", JSONArray(chunk)))
                        uploaded += result.getInt("count")
                    }

                    val uploadedNutrition = mutableListOf<JSONObject>()
                    if (nutritionRecords.isNotEmpty()) {
                        try {
                            for (chunk in syncChunks(nutritionRecords) { it.toString().toByteArray(Charsets.UTF_8).size }) {
                                val result = api.call("sync", JSONObject().put("records", JSONArray(chunk)))
                                uploaded += result.getInt("count")
                            }
                            uploadedNutrition += nutritionRecords
                        } catch (err: ApiStatusException) {
                            if (err.status == 400) {
                                nutritionNote =
                                    "Core health synced ($uploaded records); apply Supabase migration 0019 to also store calories_consumed on web."
                            } else {
                                throw err
                            }
                        }
                    }

                    val checkpointRecords =
                        if (nutritionNote != null) current.filter { it.optString("type") != "calories_consumed" }
                        else current
                    val lastSync = Instant.now().toString()
                    check(
                        syncPrefs
                            .edit()
                            .putString("previousRecords", JSONArray(checkpointRecords).toString())
                            .putString("lastSync", lastSync)
                            .commit()
                    ) {
                        "Upload succeeded, but local sync checkpoint could not be saved. Retry safely."
                    }
                    store.lastHealthSyncNote = nutritionNote
                } catch (err: Exception) {
                    fatalError = err.message ?: "Health Connect sync failed."
                }
            }

            if (paired && fatalError == null) {
                runCatching { api.getWidget(today, zone.id) }
                    .onSuccess { widgetJson ->
                        store.saveServerSnapshot(widgetJson)
                        widgetRefreshed = true
                    }
                    .onFailure { err ->
                        if (uploadFullHealth && err is ApiStatusException && err.status != 404) {
                            fatalError = err.message
                        }
                    }
            }

            WidgetUpdater.updateAll(appContext)
            ReminderScheduler.scheduleAll(appContext)

            SyncSummary(
                healthRecordsUploaded = uploaded,
                nutritionSkippedNote = nutritionNote,
                widgetRefreshed = widgetRefreshed,
                todayReadOk = todayReadOk,
                error = fatalError,
            )
        }
}
