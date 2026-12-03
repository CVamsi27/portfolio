package work.buildora.healthsync

import android.content.Context
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.max
import org.json.JSONArray
import org.json.JSONObject

data class NovaDashboardModel(
    val date: String,
    val zoneId: ZoneId,
    val timetableState: TimetableState,
    val todos: List<TodoItem>,
    val quickLinks: List<ActionLink>,
    val steps: Int,
    val stepGoal: Int,
    val activeCalories: Int,
    val sleepMinutes: Int?,
    val weightKg: Double?,
    val hydrationMl: Int?,
    val proteinGrams: Double?,
    val carbsGrams: Double?,
    val fatGrams: Double?,
    val calorieBudgetState: CalorieBudgetState,
    val goalTitle: String,
    val goalWhy: String,
    val dailyMetricLabel: String,
    val dailyMetricTarget: Int,
    val dailyMetricToday: Int,
    val streakDays: Int,
    val milestonesDone: Int,
    val milestonesTotal: Int,
    val nextMilestone: String?,
    val quote: String,
    val quoteDeck: List<String>,
    val backgroundBlocked: Boolean,
    val nutritionGranted: Boolean,
    val lastSyncedLabel: String,
    val paired: Boolean,
    val sprintBuild: String?,
)

class WidgetStateStore(context: Context) {
    private val prefs = context.getSharedPreferences("nova_widget_state", Context.MODE_PRIVATE)
    private val syncPrefs = context.getSharedPreferences("sync", Context.MODE_PRIVATE)

    var calorieBudget: Int
        get() = prefs.getInt("calorieBudget", 2000)
        set(value) {
            prefs.edit().putInt("calorieBudget", max(500, value)).putBoolean("calorieBudgetCustom", true).apply()
        }

    var isCustomCalorieBudget: Boolean
        get() = prefs.getBoolean("calorieBudgetCustom", false)
        set(value) {
            prefs.edit().putBoolean("calorieBudgetCustom", value).apply()
        }

    var stepGoal: Int
        get() = prefs.getInt("stepGoal", 8000)
        set(value) {
            prefs.edit().putInt("stepGoal", max(1000, value)).putBoolean("stepGoalCustom", true).apply()
        }

    var includeActiveBurnInBudget: Boolean
        get() = prefs.getBoolean("includeActiveBurn", false)
        set(value) {
            prefs.edit().putBoolean("includeActiveBurn", value).apply()
        }

    var lunchTime: String
        get() = prefs.getString("lunchTime", "14:00") ?: "14:00"
        set(value) {
            prefs.edit().putString("lunchTime", value).apply()
        }

    var snackTime: String
        get() = prefs.getString("snackTime", "18:00") ?: "18:00"
        set(value) {
            prefs.edit().putString("snackTime", value).apply()
        }

    var dinnerTime: String
        get() = prefs.getString("dinnerTime", "21:00") ?: "21:00"
        set(value) {
            prefs.edit().putString("dinnerTime", value).apply()
        }

    var preferredFoodAppPackage: String?
        get() = prefs.getString("preferredFoodApp", null)?.takeIf { it.isNotBlank() }
        set(value) {
            prefs.edit().putString("preferredFoodApp", value).apply()
        }

    var timetableAlertsEnabled: Boolean
        get() = prefs.getBoolean("timetableAlerts", true)
        set(value) {
            prefs.edit().putBoolean("timetableAlerts", value).apply()
        }

    var mealRemindersEnabled: Boolean
        get() = prefs.getBoolean("mealReminders", true)
        set(value) {
            prefs.edit().putBoolean("mealReminders", value).apply()
        }

    var motivationRemindersEnabled: Boolean
        get() = prefs.getBoolean("motivationReminders", true)
        set(value) {
            prefs.edit().putBoolean("motivationReminders", value).apply()
        }

    var quoteOffset: Int
        get() = prefs.getInt("quoteOffset", 0)
        set(value) {
            prefs.edit().putInt("quoteOffset", value).apply()
        }

    var isPairedCached: Boolean
        get() = prefs.getBoolean("pairedCached", false)
        set(value) {
            prefs.edit().putBoolean("pairedCached", value).apply()
        }

    var lastHealthSyncNote: String?
        get() = prefs.getString("lastHealthSyncNote", null)
        set(value) {
            prefs.edit().putString("lastHealthSyncNote", value).apply()
        }

    fun saveServerSnapshot(json: JSONObject) {
        val now = System.currentTimeMillis()
        val health = json.optJSONObject("health")
        val edit =
            prefs.edit()
                .putString("serverSnapshot", json.toString())
                .putLong("serverSnapshotAt", now)
                .putBoolean("pairedCached", true)
        if (health != null) {
            if (!isCustomCalorieBudget && health.optInt("calorieBudget", 0) > 0) {
                edit.putInt("calorieBudget", health.optInt("calorieBudget", 2000))
            }
            if (!prefs.getBoolean("stepGoalCustom", false) && health.optInt("stepGoal", 0) > 0) {
                edit.putInt("stepGoal", health.optInt("stepGoal", 8000))
            }
        }
        val goal = json.optJSONObject("goal")
        if (goal != null) {
            val serverDate = json.optString("date", LocalDate.now().toString())
            val serverMetric = goal.optInt("dailyMetricToday", 0)
            val localKey = "goalMetric:$serverDate"
            if (!prefs.contains(localKey) || serverMetric > prefs.getInt(localKey, 0)) {
                edit.putInt(localKey, serverMetric)
            }
        }
        val templatesArr = json.optJSONArray("templateBlocks")
        if (templatesArr != null && templatesArr.length() > 0) {
            edit.putString("customTimetableTemplates", templatesArr.toString())
        }
        edit.apply()
    }

    fun saveTodayHealthSnapshot(snapshot: TodayHealthSnapshot) {
        val mealObj = JSONObject()
        snapshot.mealKcalBySlot.forEach { (slot, kcal) -> mealObj.put(slot.key, kcal) }
        val countObj = JSONObject()
        snapshot.mealCountsBySlot.forEach { (slot, cnt) -> countObj.put(slot.key, cnt) }
        val json =
            JSONObject()
                .put("date", snapshot.date)
                .put("steps", snapshot.steps ?: JSONObject.NULL)
                .put("consumedKcal", snapshot.consumedKcal ?: JSONObject.NULL)
                .put("activeBurnKcal", snapshot.activeBurnKcal ?: JSONObject.NULL)
                .put("hydrationMl", snapshot.hydrationMl ?: JSONObject.NULL)
                .put("sleepMinutes", snapshot.sleepMinutes ?: JSONObject.NULL)
                .put("weightKg", snapshot.weightKg ?: JSONObject.NULL)
                .put("proteinGrams", snapshot.proteinGrams ?: JSONObject.NULL)
                .put("carbsGrams", snapshot.carbsGrams ?: JSONObject.NULL)
                .put("fatGrams", snapshot.fatGrams ?: JSONObject.NULL)
                .put("mealKcal", mealObj)
                .put("mealCounts", countObj)
                .put("nutritionGranted", snapshot.nutritionGranted)
                .put("backgroundGranted", snapshot.backgroundGranted)
                .put("backgroundBlocked", snapshot.backgroundBlocked)
                .put("readAtMs", snapshot.readAtMs)
        prefs.edit().putString("todayHealth", json.toString()).apply()
    }

    fun getTodayHealthSnapshot(todayDate: String): TodayHealthSnapshot? {
        val raw = prefs.getString("todayHealth", null) ?: return null
        return runCatching {
            val j = JSONObject(raw)
            if (j.optString("date") != todayDate) return null
            val mealKcal = mutableMapOf<MealSlot, Int>()
            val mealObj = j.optJSONObject("mealKcal")
            MealSlot.entries.forEach { slot ->
                if (mealObj != null && mealObj.has(slot.key)) {
                    mealKcal[slot] = mealObj.optInt(slot.key, 0)
                }
            }
            val mealCounts = mutableMapOf<MealSlot, Int>()
            val countObj = j.optJSONObject("mealCounts")
            MealSlot.entries.forEach { slot ->
                if (countObj != null && countObj.has(slot.key)) {
                    mealCounts[slot] = countObj.optInt(slot.key, 0)
                }
            }
            TodayHealthSnapshot(
                date = j.optString("date"),
                steps = if (j.isNull("steps")) null else j.optInt("steps"),
                consumedKcal = if (j.isNull("consumedKcal")) null else j.optInt("consumedKcal"),
                activeBurnKcal = if (j.isNull("activeBurnKcal")) null else j.optInt("activeBurnKcal"),
                hydrationMl = if (j.isNull("hydrationMl")) null else j.optInt("hydrationMl"),
                sleepMinutes = if (j.isNull("sleepMinutes")) null else j.optInt("sleepMinutes"),
                weightKg = if (j.isNull("weightKg")) null else j.optDouble("weightKg"),
                proteinGrams = if (j.isNull("proteinGrams")) null else j.optDouble("proteinGrams"),
                carbsGrams = if (j.isNull("carbsGrams")) null else j.optDouble("carbsGrams"),
                fatGrams = if (j.isNull("fatGrams")) null else j.optDouble("fatGrams"),
                mealKcalBySlot = mealKcal,
                mealCountsBySlot = mealCounts,
                nutritionGranted = j.optBoolean("nutritionGranted", false),
                backgroundGranted = j.optBoolean("backgroundGranted", false),
                backgroundBlocked = j.optBoolean("backgroundBlocked", false),
                readAtMs = j.optLong("readAtMs", 0L),
            )
        }.getOrNull()
    }

    fun dismissMealForDate(date: String, slot: MealSlot) {
        val key = "dismissedMeals:$date"
        val current = prefs.getStringSet(key, emptySet())?.toMutableSet() ?: mutableSetOf()
        current.add(slot.key)
        prefs.edit().putStringSet(key, current).apply()
    }

    fun getDismissedMeals(date: String): Set<MealSlot> {
        val raw = prefs.getStringSet("dismissedMeals:$date", emptySet()) ?: emptySet()
        return MealSlot.entries.filter { it.key in raw }.toSet()
    }

    fun getCustomTimetableTemplates(): List<CustomTimetableTemplate> {
        val arr = JSONArray(prefs.getString("customTimetableTemplates", "[]") ?: "[]")
        val out = mutableListOf<CustomTimetableTemplate>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val id = o.optString("id").trim()
            val title = o.optString("title").trim()
            val startLocal = o.optString("startLocal").trim()
            if (id.isEmpty() || title.isEmpty() || !Regex("^([01]\\d|2[0-3]):[0-5]\\d$").matches(startLocal)) {
                continue
            }
            val daysArr = o.optJSONArray("days")
            val days =
                if (daysArr != null && daysArr.length() > 0) {
                    buildList {
                        for (j in 0 until daysArr.length()) {
                            val d = daysArr.optInt(j, -1)
                            if (d in 0..6) add(d)
                        }
                    }.ifEmpty { listOf(0, 1, 2, 3, 4, 5, 6) }
                } else {
                    listOf(0, 1, 2, 3, 4, 5, 6)
                }
            val linksArr = o.optJSONArray("links")
            val links =
                buildList {
                    if (linksArr != null) {
                        for (j in 0 until linksArr.length()) {
                            val lo = linksArr.optJSONObject(j) ?: continue
                            val lLabel = lo.optString("label").trim()
                            val lUrl = lo.optString("url").trim()
                            if (lLabel.isNotEmpty() && lUrl.isNotEmpty()) {
                                add(ActionLink(lLabel, lUrl))
                            }
                        }
                    }
                }
            out += CustomTimetableTemplate(
                id = id,
                title = title,
                subtitle = o.optString("subtitle"),
                startLocal = startLocal,
                durationMinutes = o.optInt("durationMinutes", 60).coerceIn(5, 720),
                days = days,
                kind = o.optString("kind", "focus"),
                links = links,
                enabled = o.optBoolean("enabled", true),
                updatedAt = o.optLong("updatedAt", 0L),
                deleted = o.optBoolean("deleted", false),
            )
        }
        return out.sortedWith(compareBy<CustomTimetableTemplate> { it.startLocal }.thenBy { it.title })
    }

    fun templateToJson(template: CustomTimetableTemplate): JSONObject {
        val linksArr = JSONArray()
        template.links.forEach { link ->
            linksArr.put(JSONObject().put("label", link.label).put("url", link.url))
        }
        val daysArr = JSONArray()
        template.days.distinct().sorted().forEach { daysArr.put(it) }
        return JSONObject()
            .put("id", template.id)
            .put("title", template.title)
            .put("subtitle", template.subtitle)
            .put("startLocal", template.startLocal)
            .put("durationMinutes", template.durationMinutes)
            .put("days", daysArr)
            .put("kind", template.kind)
            .put("links", linksArr)
            .put("enabled", template.enabled)
            .put("updatedAt", template.updatedAt)
            .put("deleted", template.deleted)
    }

    fun saveCustomTimetableTemplate(template: CustomTimetableTemplate) {
        val current = getCustomTimetableTemplates().filter { it.id != template.id }
        val next = current + template
        val arr = JSONArray()
        next.forEach { arr.put(templateToJson(it)) }
        prefs.edit()
            .putString("customTimetableTemplates", arr.toString())
            .putLong("customTimetableUpdatedAt", System.currentTimeMillis())
            .apply()
    }

    fun deleteCustomTimetableTemplate(id: String) {
        val next = getCustomTimetableTemplates().filter { it.id != id }
        val arr = JSONArray()
        next.forEach { arr.put(templateToJson(it)) }
        prefs.edit()
            .putString("customTimetableTemplates", arr.toString())
            .putLong("customTimetableUpdatedAt", System.currentTimeMillis())
            .apply()
    }

    fun incrementLocalGoalMetric(date: String, delta: Int): Int {
        val key = "goalMetric:$date"
        val next = max(0, prefs.getInt(key, 0) + delta)
        prefs.edit().putInt(key, next).apply()
        return next
    }

    fun addCustomQuickLink(label: String, url: String) {
        val cleanLabel = label.trim()
        val cleanUrl = url.trim()
        if (cleanLabel.isEmpty() || !cleanUrl.startsWith("https://")) return
        val arr = JSONArray(prefs.getString("customQuickLinks", "[]") ?: "[]")
        arr.put(JSONObject().put("label", cleanLabel).put("url", cleanUrl))
        prefs.edit().putString("customQuickLinks", arr.toString()).apply()
    }

    fun removeCustomQuickLink(url: String) {
        val arr = JSONArray(prefs.getString("customQuickLinks", "[]") ?: "[]")
        val next = JSONArray()
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            if (item.optString("url") != url) next.put(item)
        }
        prefs.edit().putString("customQuickLinks", next.toString()).apply()
    }

    fun getCustomQuickLinks(): List<ActionLink> {
        val arr = JSONArray(prefs.getString("customQuickLinks", "[]") ?: "[]")
        val list = mutableListOf<ActionLink>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val label = o.optString("label")
            val url = o.optString("url")
            if (label.isNotBlank() && url.startsWith("https://")) {
                list += ActionLink(label, url)
            }
        }
        return list
    }

    fun addCustomMotivationQuote(text: String) {
        val clean = text.trim()
        if (clean.isEmpty()) return
        val arr = JSONArray(prefs.getString("customQuotes", "[]") ?: "[]")
        arr.put(clean)
        prefs.edit().putString("customQuotes", arr.toString()).apply()
    }

    fun getCustomMotivationQuotes(): List<String> {
        val arr = JSONArray(prefs.getString("customQuotes", "[]") ?: "[]")
        return buildList {
            for (i in 0 until arr.length()) {
                val s = arr.optString(i).trim()
                if (s.isNotEmpty()) add(s)
            }
        }
    }

    fun getMealReminderConfigs(): List<MealReminderConfig> {
        fun parse(time: String, defH: Int, defM: Int): Pair<Int, Int> {
            val parts = time.split(":")
            val h = parts.getOrNull(0)?.toIntOrNull()?.coerceIn(0, 23) ?: defH
            val m = parts.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 59) ?: defM
            return h to m
        }
        val (lh, lm) = parse(lunchTime, 14, 0)
        val (sh, sm) = parse(snackTime, 18, 0)
        val (dh, dm) = parse(dinnerTime, 21, 0)
        return listOf(
            MealReminderConfig(MealSlot.LUNCH, "Lunch", lh, lm),
            MealReminderConfig(MealSlot.SNACK, "Snacks", sh, sm),
            MealReminderConfig(MealSlot.DINNER, "Dinner", dh, dm),
        )
    }

    fun loadResolvedModel(
        nowMillis: Long = System.currentTimeMillis(),
        zoneId: ZoneId = ZoneId.systemDefault(),
    ): NovaDashboardModel {
        val zonedNow = Instant.ofEpochMilli(nowMillis).atZone(zoneId)
        val today = zonedNow.toLocalDate()
        val todayStr = today.toString()

        val serverJson =
            prefs.getString("serverSnapshot", null)?.let { runCatching { JSONObject(it) }.getOrNull() }
        val serverSnapshotAt = prefs.getLong("serverSnapshotAt", 0L)
        val customUpdatedAt = prefs.getLong("customTimetableUpdatedAt", 0L)
        val serverSameDay = serverJson?.optString("date") == todayStr
        val customTemplates = getCustomTimetableTemplates().filter { !it.deleted && it.enabled }

        val blocks: List<TimetableBlock> =
            if (customTemplates.isNotEmpty() && (!serverSameDay || customUpdatedAt > serverSnapshotAt)) {
                expandCustomTemplatesForDate(customTemplates, today, zoneId)
                    .ifEmpty { defaultTimetableForDate(today, zoneId) }
            } else if (serverSameDay && serverJson?.has("timetable") == true) {
                parseServerTimetable(serverJson.optJSONArray("timetable"))
                    .ifEmpty {
                        if (customTemplates.isNotEmpty()) {
                            expandCustomTemplatesForDate(customTemplates, today, zoneId)
                                .ifEmpty { defaultTimetableForDate(today, zoneId) }
                        } else {
                            defaultTimetableForDate(today, zoneId)
                        }
                    }
            } else if (customTemplates.isNotEmpty()) {
                expandCustomTemplatesForDate(customTemplates, today, zoneId)
                    .ifEmpty { defaultTimetableForDate(today, zoneId) }
            } else {
                defaultTimetableForDate(today, zoneId)
            }

        val timetableState = resolveTimetableState(blocks, nowMillis, zoneId)

        val todos = mutableListOf<TodoItem>()
        serverJson?.optJSONArray("todos")?.let { arr ->
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                todos +=
                    TodoItem(
                        id = o.optString("id"),
                        text = o.optString("text"),
                        priority = o.optString("priority", "P2"),
                        tag = o.optString("tag", "Personal"),
                        url = o.optString("url", "https://personal.buildora.work/todo"),
                        done = false,
                    )
            }
        }

        val serverLinks = mutableListOf<ActionLink>()
        serverJson?.optJSONArray("quickLinks")?.let { arr ->
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val label = o.optString("label")
                val url = o.optString("url")
                if (label.isNotBlank() && url.startsWith("https://")) {
                    serverLinks += ActionLink(label, url)
                }
            }
        }
        val defaultLinks =
            listOf(
                ActionLink("Today in NOVA", "https://personal.buildora.work/hub?date=$todayStr"),
                ActionLink("Plan & Timetable", "https://personal.buildora.work/plan?date=$todayStr"),
                ActionLink("Health Dashboard", "https://personal.buildora.work/health?date=$todayStr"),
                ActionLink("Goals", "https://personal.buildora.work/goal"),
            )
        val mergedLinks =
            (getCustomQuickLinks() + serverLinks + defaultLinks).distinctBy { it.url }

        val hcToday = getTodayHealthSnapshot(todayStr)
        val serverHealth = if (serverSameDay) serverJson?.optJSONObject("health") else null

        val mergedMealKcal = hcToday?.mealKcalBySlot.orEmpty()
        val mergedMealCounts = hcToday?.mealCountsBySlot.orEmpty()

        val serverConsumed =
            if (serverHealth != null && !serverHealth.isNull("serverCaloriesConsumed"))
                serverHealth.optInt("serverCaloriesConsumed")
            else null
        val hcConsumed = hcToday?.consumedKcal
        val consumedKcal = max(hcConsumed ?: 0, serverConsumed ?: 0)

        val steps =
            max(
                hcToday?.steps ?: 0,
                if (serverHealth != null && !serverHealth.isNull("serverSteps"))
                    serverHealth.optInt("serverSteps")
                else 0,
            )

        val activeBurn =
            max(
                hcToday?.activeBurnKcal ?: 0,
                if (serverHealth != null && !serverHealth.isNull("serverActiveCalories"))
                    serverHealth.optInt("serverActiveCalories")
                else 0,
            )

        val sleepMins =
            hcToday?.sleepMinutes
                ?: if (serverHealth != null && !serverHealth.isNull("serverSleepMinutes"))
                    serverHealth.optInt("serverSleepMinutes")
                else null

        val weightKg =
            hcToday?.weightKg
                ?: if (serverHealth != null && !serverHealth.isNull("serverWeightKg"))
                    serverHealth.optDouble("serverWeightKg")
                else null

        val hydrationMl =
            hcToday?.hydrationMl
                ?: if (serverHealth != null && !serverHealth.isNull("serverHydrationMl"))
                    serverHealth.optInt("serverHydrationMl")
                else null

        val calorieBudgetState =
            evaluateCalorieBudget(
                consumedKcal = consumedKcal,
                budgetKcal = calorieBudget,
                activeBurnKcal = activeBurn,
                includeActiveBurn = includeActiveBurnInBudget,
                mealKcalBySlot = mergedMealKcal,
                mealItemCounts = mergedMealCounts,
                dismissedSlots = getDismissedMeals(todayStr),
                configs = getMealReminderConfigs(),
                currentHour = zonedNow.hour,
                currentMinute = zonedNow.minute,
            )

        val serverGoal = serverJson?.optJSONObject("goal")
        val goalTitle =
            serverGoal?.optString("title")?.takeIf { it.isNotBlank() }
                ?: "Personal Goal & Daily Momentum"
        val goalWhy =
            serverGoal?.optString("why")?.takeIf { it.isNotBlank() }
                ?: "One useful move at a time builds the life and career you are aiming for."
        val dailyMetricLabel =
            serverGoal?.optString("dailyMetricLabel")?.takeIf { it.isNotBlank() }
                ?: "Useful moves"
        val dailyMetricTarget =
            serverGoal?.optInt("dailyMetricTarget", 3)?.takeIf { it > 0 } ?: 3
        val serverMetricToday =
            if (serverSameDay && serverGoal != null) serverGoal.optInt("dailyMetricToday", 0) else 0
        val localMetricToday = prefs.getInt("goalMetric:$todayStr", 0)
        val dailyMetricToday = max(serverMetricToday, localMetricToday)
        val streakDays = serverGoal?.optInt("streakDays", 0) ?: 0
        val milestonesDone = serverGoal?.optInt("milestonesDone", 0) ?: 0
        val milestonesTotal = serverGoal?.optInt("milestonesTotal", 0) ?: 0
        val nextMilestone =
            serverGoal?.optString("nextMilestone")?.takeIf {
                it.isNotBlank() && !serverGoal.isNull("nextMilestone")
            }

        val serverMot = serverJson?.optJSONObject("motivation")
        val serverDeck = buildList {
            val arr = serverMot?.optJSONArray("deck")
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val s = arr.optString(i).trim()
                    if (s.isNotEmpty()) add(s)
                }
            }
        }
        val combinedDeck = (getCustomMotivationQuotes() + serverDeck).distinct()
        val quote =
            MotivationEngine.resolveMotivation(
                deck = combinedDeck,
                dateKey = todayStr,
                hourOfDay = zonedNow.hour,
                manualOffset = quoteOffset,
            )

        val lastRefreshMs = max(prefs.getLong("serverSnapshotAt", 0L), hcToday?.readAtMs ?: 0L)
        val lastSyncedLabel =
            if (lastRefreshMs > 0L) {
                val t = Instant.ofEpochMilli(lastRefreshMs).atZone(zoneId).toLocalTime()
                "%02d:%02d".format(t.hour, t.minute)
            } else {
                syncPrefs.getString("lastSync", null)?.let {
                    runCatching {
                        val t = Instant.parse(it).atZone(zoneId).toLocalTime()
                        "%02d:%02d".format(t.hour, t.minute)
                    }.getOrNull()
                } ?: "Local"
            }

        val sprintBuild =
            if (serverSameDay) {
                serverJson?.optJSONObject("sprintFocus")?.optString("build")?.takeIf { it.isNotBlank() }
            } else null

        return NovaDashboardModel(
            date = todayStr,
            zoneId = zoneId,
            timetableState = timetableState,
            todos = todos,
            quickLinks = mergedLinks,
            steps = steps,
            stepGoal = stepGoal,
            activeCalories = activeBurn,
            sleepMinutes = sleepMins,
            weightKg = weightKg,
            hydrationMl = hydrationMl,
            proteinGrams = hcToday?.proteinGrams,
            carbsGrams = hcToday?.carbsGrams,
            fatGrams = hcToday?.fatGrams,
            calorieBudgetState = calorieBudgetState,
            goalTitle = goalTitle,
            goalWhy = goalWhy,
            dailyMetricLabel = dailyMetricLabel,
            dailyMetricTarget = dailyMetricTarget,
            dailyMetricToday = dailyMetricToday,
            streakDays = streakDays,
            milestonesDone = milestonesDone,
            milestonesTotal = milestonesTotal,
            nextMilestone = nextMilestone,
            quote = quote,
            quoteDeck = if (combinedDeck.isNotEmpty()) combinedDeck else MotivationEngine.fallbackQuotes,
            backgroundBlocked = hcToday?.backgroundBlocked == true,
            nutritionGranted = hcToday?.nutritionGranted == true,
            lastSyncedLabel = lastSyncedLabel,
            paired = isPairedCached,
            sprintBuild = sprintBuild,
        )
    }

    private fun parseServerTimetable(arr: JSONArray?): List<TimetableBlock> {
        if (arr == null) return emptyList()
        val list = mutableListOf<TimetableBlock>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val linksArr = o.optJSONArray("links")
            val links = buildList {
                if (linksArr != null) {
                    for (j in 0 until linksArr.length()) {
                        val lo = linksArr.optJSONObject(j) ?: continue
                        val label = lo.optString("label")
                        val url = lo.optString("url")
                        if (label.isNotBlank() && url.startsWith("https://")) {
                            add(ActionLink(label, url))
                        }
                    }
                }
            }
            list +=
                TimetableBlock(
                    id = o.optString("id"),
                    startLocal = o.optString("startLocal"),
                    endLocal = o.optString("endLocal"),
                    startAtMs = o.optLong("startAtMs"),
                    endAtMs = o.optLong("endAtMs"),
                    durationMinutes = o.optInt("durationMinutes", 30),
                    title = o.optString("title"),
                    subtitle = o.optString("subtitle"),
                    kind = o.optString("kind", "study"),
                    done = o.optBoolean("done", false),
                    url = o.optString("url", "https://personal.buildora.work/hub"),
                    links = links,
                )
        }
        return list
    }
}
