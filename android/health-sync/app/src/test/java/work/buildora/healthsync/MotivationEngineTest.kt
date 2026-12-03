package work.buildora.healthsync

import org.junit.Assert.*
import org.junit.Test

class MotivationEngineTest {
    @Test
    fun motivationRotatesByOffsetAndFallsBackWhenDeckIsEmpty() {
        val emptyQuote = MotivationEngine.resolveMotivation(emptyList(), "2026-12-03", 10, 0)
        assertTrue(MotivationEngine.fallbackQuotes.contains(emptyQuote))

        val deck = listOf("Quote A", "Quote B", "Quote C", "Quote A")
        val first = MotivationEngine.resolveMotivation(deck, "2026-12-03", 10, 0)
        val second = MotivationEngine.resolveMotivation(deck, "2026-12-03", 10, 1)
        val wrapped = MotivationEngine.resolveMotivation(deck, "2026-12-03", 10, 3)

        assertNotEquals(first, second)
        assertEquals(first, wrapped)
    }

    @Test
    fun streakAndProgressFormatCleanly() {
        assertEquals("Start streak today", MotivationEngine.formatStreakLabel(0))
        assertEquals("1 day streak", MotivationEngine.formatStreakLabel(1))
        assertEquals("7 day streak", MotivationEngine.formatStreakLabel(7))
        assertEquals(66, MotivationEngine.goalProgressPercent(2, 3))
        assertEquals(100, MotivationEngine.goalProgressPercent(5, 3))
    }
}
