package work.buildora.healthsync

import kotlin.math.max
import kotlin.math.min

enum class MealSlot(val key: String, val defaultLabel: String) {
    BREAKFAST("breakfast", "Breakfast"),
    LUNCH("lunch", "Lunch"),
    SNACK("snack", "Snacks"),
    DINNER("dinner", "Dinner"),
}

enum class MealCheckStatus {
    LOGGED,
    DUE_NOW,
    UPCOMING,
    DISMISSED,
}

data class MealReminderConfig(
    val slot: MealSlot,
    val label: String,
    val hour: Int,
    val minute: Int,
)

data class MealLogSummary(
    val slot: MealSlot,
    val label: String,
    val timeLabel: String,
    val status: MealCheckStatus,
    val loggedKcal: Int,
    val itemCount: Int,
)

data class CalorieBudgetState(
    val consumedKcal: Int,
    val budgetKcal: Int,
    val activeBurnKcal: Int,
    val effectiveBudgetKcal: Int,
    val remainingKcal: Int,
    val isOverBudget: Boolean,
    val progressPercent: Int,
    val meals: List<MealLogSummary>,
    val urgentMeal: MealLogSummary?,
)

/**
 * Health Connect MealType constants (without requiring Android framework dependency):
 * 0 = UNKNOWN, 1 = BREAKFAST, 2 = LUNCH, 3 = DINNER, 4 = SNACK.
 */
fun classifyMealSlot(hcMealType: Int, localHour: Int, localMinute: Int): MealSlot {
    return when (hcMealType) {
        1 -> MealSlot.BREAKFAST
        2 -> MealSlot.LUNCH
        3 -> MealSlot.DINNER
        4 -> MealSlot.SNACK
        else -> {
            val mins = localHour * 60 + localMinute
            when {
                mins < 11 * 60 + 30 -> MealSlot.BREAKFAST
                mins < 16 * 60 + 30 -> MealSlot.LUNCH
                mins < 19 * 60 + 30 -> MealSlot.SNACK
                else -> MealSlot.DINNER
            }
        }
    }
}

fun defaultMealConfigs(): List<MealReminderConfig> =
    listOf(
        MealReminderConfig(MealSlot.LUNCH, "Lunch", 14, 0),
        MealReminderConfig(MealSlot.SNACK, "Snacks", 18, 0),
        MealReminderConfig(MealSlot.DINNER, "Dinner", 21, 0),
    )

fun evaluateCalorieBudget(
    consumedKcal: Int,
    budgetKcal: Int,
    activeBurnKcal: Int,
    includeActiveBurn: Boolean,
    mealKcalBySlot: Map<MealSlot, Int>,
    mealItemCounts: Map<MealSlot, Int>,
    dismissedSlots: Set<MealSlot>,
    configs: List<MealReminderConfig>,
    currentHour: Int,
    currentMinute: Int,
): CalorieBudgetState {
    val safeBudget = max(500, budgetKcal)
    val safeBurn = max(0, activeBurnKcal)
    val effectiveBudget = safeBudget + if (includeActiveBurn) safeBurn else 0
    val safeConsumed = max(0, consumedKcal)
    val remaining = effectiveBudget - safeConsumed
    val progress = min(100, ((safeConsumed.toDouble() / effectiveBudget.toDouble()) * 100.0).toInt())
    val nowMinutes = currentHour * 60 + currentMinute

    val meals =
        configs.map { cfg ->
            val logged = max(0, mealKcalBySlot[cfg.slot] ?: 0)
            val count = max(0, mealItemCounts[cfg.slot] ?: 0)
            val triggerMinutes = cfg.hour * 60 + cfg.minute
            val status =
                when {
                    logged > 0 || count > 0 -> MealCheckStatus.LOGGED
                    cfg.slot in dismissedSlots -> MealCheckStatus.DISMISSED
                    nowMinutes >= triggerMinutes -> MealCheckStatus.DUE_NOW
                    else -> MealCheckStatus.UPCOMING
                }
            val timeLabel = "%02d:%02d".format(cfg.hour, cfg.minute)
            MealLogSummary(
                slot = cfg.slot,
                label = cfg.label,
                timeLabel = timeLabel,
                status = status,
                loggedKcal = logged,
                itemCount = count,
            )
        }

    val urgent = meals.lastOrNull { it.status == MealCheckStatus.DUE_NOW }

    return CalorieBudgetState(
        consumedKcal = safeConsumed,
        budgetKcal = safeBudget,
        activeBurnKcal = safeBurn,
        effectiveBudgetKcal = effectiveBudget,
        remainingKcal = remaining,
        isOverBudget = remaining < 0,
        progressPercent = progress,
        meals = meals,
        urgentMeal = urgent,
    )
}
