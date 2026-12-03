package work.buildora.healthsync

import kotlin.math.max
import kotlin.math.min

object MotivationEngine {
    val fallbackQuotes =
        listOf(
            "Ship concrete proof today. Consistency compounds quietly.",
            "Give the current block your full focus; tomorrow takes care of itself.",
            "One logged meal, one steady walk, one real outreach — momentum is built in small wins.",
            "Protect the daily system and the big goal becomes inevitable.",
            "Show up at a pace you can repeat tomorrow.",
        )

    fun resolveMotivation(
        deck: List<String>,
        dateKey: String,
        hourOfDay: Int,
        manualOffset: Int,
    ): String {
        val clean = deck.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        val effective = if (clean.isNotEmpty()) clean else fallbackQuotes
        val dateSeed = dateKey.sumOf { it.code }
        val periodBucket = (max(0, hourOfDay) / 4)
        val rawIndex = dateSeed + periodBucket + manualOffset
        val idx = ((rawIndex % effective.size) + effective.size) % effective.size
        return effective[idx]
    }

    fun formatStreakLabel(streakDays: Int): String =
        when {
            streakDays <= 0 -> "Start streak today"
            streakDays == 1 -> "1 day streak"
            else -> "$streakDays day streak"
        }

    fun goalProgressPercent(current: Int, target: Int): Int {
        if (target <= 0) return 0
        return min(100, max(0, ((current.toDouble() / target.toDouble()) * 100.0).toInt()))
    }
}
