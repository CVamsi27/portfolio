package work.buildora.healthsync

import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import org.junit.Assert.*
import org.junit.Test

class TimetableEngineTest {
    private val ist = ZoneId.of("Asia/Kolkata")
    private val weekday = LocalDate.of(2026, 12, 3) // Thursday
    private val saturday = LocalDate.of(2026, 12, 5)
    private val sunday = LocalDate.of(2026, 12, 6)

    @Test
    fun activeBlockProgressAndNextTransitionCalculateAccurately() {
        val blocks = defaultTimetableForDate(weekday, ist)
        // 10:00 AM is exactly halfway through 09:00-11:00 Deep Focus Block 1
        val now = weekday.atTime(LocalTime.of(10, 0)).atZone(ist).toInstant().toEpochMilli()
        val state = resolveTimetableState(blocks, now, ist)

        assertNotNull(state.activeBlock)
        assertEquals("Deep Focus Block 1", state.activeBlock!!.title)
        assertEquals(50, state.progressPercent)
        assertEquals(60, state.minutesRemaining)
        assertNotNull(state.nextBlock)
        assertEquals("11:15", state.nextBlock!!.startLocal)
        assertEquals(
            weekday.atTime(LocalTime.of(11, 0)).atZone(ist).toInstant().toEpochMilli(),
            state.nextTransitionEpochMs,
        )
        assertTrue(state.activeBlock!!.links.any { it.url.startsWith("https://") })
    }

    @Test
    fun gapBetweenBlocksPointsToUpcomingBlockStart() {
        val blocks = defaultTimetableForDate(weekday, ist)
        // 11:05 AM is inside the 15-min break before 11:15
        val now = weekday.atTime(LocalTime.of(11, 5)).atZone(ist).toInstant().toEpochMilli()
        val state = resolveTimetableState(blocks, now, ist)

        assertNull(state.activeBlock)
        assertNotNull(state.nextBlock)
        assertEquals("11:15", state.nextBlock!!.startLocal)
        assertEquals(10, state.minutesUntilNext)
        assertEquals(state.nextBlock!!.startAtMs, state.nextTransitionEpochMs)
    }

    @Test
    fun saturdayHasWeeklyReviewAndSundayHasZeroFocusOrStudyBlocks() {
        val satBlocks = defaultTimetableForDate(saturday, ist)
        val sunBlocks = defaultTimetableForDate(sunday, ist)

        assertEquals(1, satBlocks.count { it.kind == "study" })
        assertEquals(0, sunBlocks.count { it.kind in setOf("study", "focus", "work") })
        assertEquals(3, sunBlocks.count { it.kind == "meal" })
        val allTitles = (satBlocks + sunBlocks + defaultTimetableForDate(weekday, ist))
            .joinToString(" ") { "${it.title} ${it.subtitle} ${it.links.joinToString(" ") { l -> l.url }}" }
        assertFalse(allTitles.contains("Docita", ignoreCase = true))
        assertFalse(allTitles.contains("study.buildora", ignoreCase = true))
        assertFalse(allTitles.contains("CVamsi27", ignoreCase = true))
    }

    @Test
    fun customTemplatesExpandByWeekdayAndResolveRelativeLinks() {
        val templates = listOf(
            CustomTimetableTemplate(
                id = "custom-1",
                title = "Language Practice",
                subtitle = "Speaking drill",
                startLocal = "17:00",
                durationMinutes = 45,
                days = listOf(4), // Thursday
                kind = "study",
                links = listOf(ActionLink("Open Plan", "/plan")),
            ),
            CustomTimetableTemplate(
                id = "custom-sat",
                title = "Saturday Only",
                subtitle = "",
                startLocal = "10:00",
                durationMinutes = 60,
                days = listOf(6), // Saturday
                kind = "event",
                links = emptyList(),
            ),
        )
        val thuBlocks = expandCustomTemplatesForDate(templates, weekday, ist)
        assertEquals(1, thuBlocks.size)
        assertEquals("Language Practice", thuBlocks[0].title)
        assertEquals("17:45", thuBlocks[0].endLocal)
        assertEquals("https://personal.buildora.work/plan", thuBlocks[0].links[0].url)

        val sunBlocks = expandCustomTemplatesForDate(templates, sunday, ist)
        assertEquals(0, sunBlocks.size)
    }
}
