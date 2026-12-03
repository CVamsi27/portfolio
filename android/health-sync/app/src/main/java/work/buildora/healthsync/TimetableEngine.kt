package work.buildora.healthsync

import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import kotlin.math.max
import kotlin.math.min

data class ActionLink(
    val label: String,
    val url: String,
)

data class TimetableBlock(
    val id: String,
    val startLocal: String,
    val endLocal: String,
    val startAtMs: Long,
    val endAtMs: Long,
    val durationMinutes: Int,
    val title: String,
    val subtitle: String,
    val kind: String,
    val done: Boolean,
    val url: String,
    val links: List<ActionLink>,
)

data class TodoItem(
    val id: String,
    val text: String,
    val priority: String,
    val tag: String,
    val url: String,
    val done: Boolean = false,
)

data class CustomTimetableTemplate(
    val id: String,
    val title: String,
    val subtitle: String,
    val startLocal: String,
    val durationMinutes: Int,
    val days: List<Int>, // 0 (Sun) .. 6 (Sat), matching web Date#getDay()
    val kind: String,
    val links: List<ActionLink>,
    val enabled: Boolean = true,
    val updatedAt: Long = System.currentTimeMillis(),
    val deleted: Boolean = false,
)

data class TimetableState(
    val activeBlock: TimetableBlock?,
    val nextBlock: TimetableBlock?,
    val upcomingBlocks: List<TimetableBlock>,
    val allBlocks: List<TimetableBlock>,
    val progressPercent: Int,
    val minutesRemaining: Int,
    val minutesUntilNext: Int,
    val nextTransitionEpochMs: Long,
)

private fun jsDayOfWeek(date: LocalDate): Int =
    when (date.dayOfWeek) {
        DayOfWeek.SUNDAY -> 0
        DayOfWeek.MONDAY -> 1
        DayOfWeek.TUESDAY -> 2
        DayOfWeek.WEDNESDAY -> 3
        DayOfWeek.THURSDAY -> 4
        DayOfWeek.FRIDAY -> 5
        DayOfWeek.SATURDAY -> 6
    }

fun expandCustomTemplatesForDate(
    templates: List<CustomTimetableTemplate>,
    date: LocalDate,
    zoneId: ZoneId,
): List<TimetableBlock> {
    val dow = jsDayOfWeek(date)
    return templates
        .asSequence()
        .filter { !it.deleted && it.enabled && dow in it.days }
        .mapNotNull { tpl ->
            val startT = runCatching { LocalTime.parse(tpl.startLocal) }.getOrNull() ?: return@mapNotNull null
            val startMins = startT.hour * 60 + startT.minute
            val dur = tpl.durationMinutes.coerceIn(5, max(5, 1440 - startMins))
            val endMins = startMins + dur
            val endT =
                if (endMins >= 1440) LocalTime.of(23, 59)
                else LocalTime.of(endMins / 60, endMins % 60)
            val endLocal = "%02d:%02d".format(endT.hour, endT.minute)
            val startMs = date.atTime(startT).atZone(zoneId).toInstant().toEpochMilli()
            val endMs = startMs + dur * 60_000L
            val resolvedLinks =
                tpl.links.map { link ->
                    val resolvedUrl =
                        if (link.url.startsWith("/") && !link.url.startsWith("//")) {
                            "https://personal.buildora.work${link.url}"
                        } else {
                            link.url
                        }
                    ActionLink(link.label, resolvedUrl)
                }
            TimetableBlock(
                id = "custom:$date:${tpl.id}",
                startLocal = tpl.startLocal,
                endLocal = endLocal,
                startAtMs = startMs,
                endAtMs = endMs,
                durationMinutes = dur,
                title = tpl.title,
                subtitle = tpl.subtitle,
                kind = tpl.kind,
                done = false,
                url = resolvedLinks.firstOrNull()?.url ?: "https://personal.buildora.work/plan?date=$date",
                links = resolvedLinks,
            )
        }
        .sortedWith(compareBy<TimetableBlock> { it.startAtMs }.thenBy { it.id })
        .toList()
}

fun defaultTimetableForDate(date: LocalDate, zoneId: ZoneId): List<TimetableBlock> {
    val dow = date.dayOfWeek
    fun block(
        id: String,
        start: String,
        end: String,
        title: String,
        subtitle: String,
        kind: String,
        links: List<ActionLink>,
    ): TimetableBlock {
        val startT = LocalTime.parse(start)
        val endT = LocalTime.parse(end)
        val startMs = date.atTime(startT).atZone(zoneId).toInstant().toEpochMilli()
        val endMs = date.atTime(endT).atZone(zoneId).toInstant().toEpochMilli()
        val dur = max(1, ((endMs - startMs) / 60_000L).toInt())
        return TimetableBlock(
            id = id,
            startLocal = start,
            endLocal = end,
            startAtMs = startMs,
            endAtMs = endMs,
            durationMinutes = dur,
            title = title,
            subtitle = subtitle,
            kind = kind,
            done = false,
            url = links.firstOrNull()?.url ?: "https://personal.buildora.work/hub?date=$date",
            links = links,
        )
    }

    val list = mutableListOf(
        block(
            id = "morning:$date",
            start = "07:00",
            end = "07:30",
            title = "Morning Setup & Daily Priority",
            subtitle = "Review today's goal and top 3 priorities",
            kind = "event",
            links = listOf(ActionLink("Today in NOVA", "https://personal.buildora.work/hub?date=$date")),
        ),
        block(
            id = "movement:$date",
            start = "07:30",
            end = "08:15",
            title = "Movement & Daily Steps",
            subtitle = "Activity syncs automatically via Health Connect",
            kind = "health",
            links = listOf(ActionLink("Health Dashboard", "https://personal.buildora.work/health?date=$date")),
        ),
    )

    when (dow) {
        DayOfWeek.SUNDAY -> {
            // Sunday recharge: no focus/work blocks by default
        }
        DayOfWeek.SATURDAY -> {
            list += block(
                id = "sat-review:$date",
                start = "09:30",
                end = "11:00",
                title = "Weekly Review & Next Week Plan",
                subtitle = "Review progress and tune your recurring blocks",
                kind = "study",
                links = listOf(
                    ActionLink("Plan & Timetable", "https://personal.buildora.work/plan?date=$date"),
                    ActionLink("Weekly Review", "https://personal.buildora.work/review?date=$date"),
                ),
            )
        }
        else -> {
            list += block(
                id = "focus-1:$date",
                start = "09:00",
                end = "11:00",
                title = "Deep Focus Block 1",
                subtitle = "Protect uninterrupted time for your #1 priority",
                kind = "focus",
                links = listOf(
                    ActionLink("Start Focus Sprint", "https://personal.buildora.work/plan?view=focus&date=$date"),
                    ActionLink("Tasks", "https://personal.buildora.work/todo?date=$date"),
                ),
            )
            list += block(
                id = "focus-2:$date",
                start = "11:15",
                end = "12:45",
                title = "Deep Focus Block 2",
                subtitle = "Build, write, or advance core projects",
                kind = "work",
                links = listOf(
                    ActionLink("Goals", "https://personal.buildora.work/goal"),
                    ActionLink("Plan & Timetable", "https://personal.buildora.work/plan?date=$date"),
                ),
            )
            list += block(
                id = "learning:$date",
                start = "15:00",
                end = "16:30",
                title = "Skill Practice & Review",
                subtitle = "Afternoon learning, deliberate practice, or wrap-up",
                kind = "study",
                links = listOf(
                    ActionLink("Today in NOVA", "https://personal.buildora.work/hub?date=$date"),
                    ActionLink("Tasks", "https://personal.buildora.work/todo?date=$date"),
                ),
            )
        }
    }

    list += block(
        id = "lunch:$date",
        start = "14:00",
        end = "14:45",
        title = "Lunch · Health Connect Check",
        subtitle = "2:00 PM synced nutrition checkpoint",
        kind = "meal",
        links = listOf(ActionLink("Health & Budget", "https://personal.buildora.work/health?date=$date")),
    )
    list += block(
        id = "snack:$date",
        start = "18:00",
        end = "18:30",
        title = "Snacks · Health Connect Check",
        subtitle = "6:00 PM synced nutrition checkpoint",
        kind = "meal",
        links = listOf(ActionLink("Health & Budget", "https://personal.buildora.work/health?date=$date")),
    )
    list += block(
        id = "dinner:$date",
        start = "21:00",
        end = "21:45",
        title = "Dinner · Health Connect Check",
        subtitle = "9:00 PM synced nutrition checkpoint",
        kind = "meal",
        links = listOf(ActionLink("Health & Budget", "https://personal.buildora.work/health?date=$date")),
    )
    list += block(
        id = "wind-down:$date",
        start = "22:00",
        end = "22:15",
        title = "Evening Wind-down",
        subtitle = "Prepare rest for tomorrow",
        kind = "event",
        links = listOf(ActionLink("Routine", "https://personal.buildora.work/routine")),
    )

    return list.sortedBy { it.startAtMs }
}

fun resolveTimetableState(
    blocks: List<TimetableBlock>,
    nowMillis: Long,
    zoneId: ZoneId,
): TimetableState {
    val sorted = blocks.sortedWith(compareBy<TimetableBlock> { it.startAtMs }.thenBy { it.id })
    val active = sorted.firstOrNull { !it.done && nowMillis >= it.startAtMs && nowMillis < it.endAtMs }
    val upcoming = sorted.filter { !it.done && it.startAtMs > nowMillis }
    val next = upcoming.firstOrNull()

    val progressPercent =
        if (active != null && active.endAtMs > active.startAtMs) {
            val elapsed = (nowMillis - active.startAtMs).toDouble()
            val span = (active.endAtMs - active.startAtMs).toDouble()
            min(100, max(0, ((elapsed / span) * 100.0).toInt()))
        } else {
            0
        }

    val minutesRemaining =
        if (active != null) max(1, ((active.endAtMs - nowMillis + 59_999L) / 60_000L).toInt())
        else 0

    val minutesUntilNext =
        if (next != null) max(0, ((next.startAtMs - nowMillis + 59_999L) / 60_000L).toInt())
        else 0

    val candidates = buildList {
        if (active != null && active.endAtMs > nowMillis) add(active.endAtMs)
        if (next != null && next.startAtMs > nowMillis) add(next.startAtMs)
    }
    val nextDayStart =
        Instant.ofEpochMilli(nowMillis)
            .atZone(zoneId)
            .toLocalDate()
            .plusDays(1)
            .atTime(0, 5)
            .atZone(zoneId)
            .toInstant()
            .toEpochMilli()

    val nextTransition = candidates.minOrNull() ?: nextDayStart

    return TimetableState(
        activeBlock = active,
        nextBlock = next,
        upcomingBlocks = upcoming,
        allBlocks = sorted,
        progressPercent = progressPercent,
        minutesRemaining = minutesRemaining,
        minutesUntilNext = minutesUntilNext,
        nextTransitionEpochMs = nextTransition,
    )
}
