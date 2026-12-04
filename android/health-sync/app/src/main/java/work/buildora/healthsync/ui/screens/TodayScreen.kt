package work.buildora.healthsync.ui.screens

import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateIntAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.Crossfade
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import work.buildora.healthsync.MealCheckStatus
import work.buildora.healthsync.MotivationEngine
import work.buildora.healthsync.ui.NovaAppState
import work.buildora.healthsync.ui.NovaColors
import work.buildora.healthsync.ui.components.AnimatedProgressBar
import work.buildora.healthsync.ui.components.KeyValueRow
import work.buildora.healthsync.ui.components.NovaCard
import work.buildora.healthsync.ui.components.PillButton
import work.buildora.healthsync.ui.components.SectionLabel

private val TAB_TODAY = 0
private val TAB_HEALTH = 2

@Composable
fun TodayScreen(state: NovaAppState) {
    val model = state.model
    LazyColumn(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(bottom = 16.dp),
    ) {
        if (model == null) {
            item {
                ShimmerSection()
            }
            return@LazyColumn
        }
        val active = model.timetableState.activeBlock
        val hero = active ?: model.timetableState.nextBlock

        // 1. Live Block Card
        item {
            NovaCard(active = true) {
                Text(
                    text = when {
                        active != null ->
                            "NOW · ${model.timetableState.minutesRemaining}m left (${active.startLocal}–${active.endLocal})"
                        hero != null ->
                            "NEXT IN ${model.timetableState.minutesUntilNext}m (${hero.startLocal}–${hero.endLocal})"
                        else -> "ALL BLOCKS COMPLETE"
                    },
                    style = MaterialTheme.typography.labelMedium,
                    color = NovaColors.Teal,
                )
                Text(
                    text = hero?.title ?: "Today's timetable completed",
                    style = MaterialTheme.typography.titleLarge,
                    color = NovaColors.TextPrimary,
                    modifier = Modifier.padding(top = 4.dp),
                )
                Text(
                    text = hero?.subtitle ?: "Protect rest & tomorrow's 07:00 start",
                    style = MaterialTheme.typography.bodyMedium,
                    color = NovaColors.TextSecondary,
                    modifier = Modifier.padding(top = 2.dp),
                )
                if (active != null) {
                    AnimatedProgressBar(
                        percent = model.timetableState.progressPercent.toFloat(),
                        modifier = Modifier.padding(top = 8.dp),
                    )
                }
                if (hero != null && hero.links.isNotEmpty()) {
                    LazyRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier.padding(top = 10.dp),
                    ) {
                        items(hero.links.take(3).size) { index ->
                            val link = hero.links.take(3)[index]
                            PillButton(label = "${link.label} ↗", color = NovaColors.Teal) {
                                state.openLink(link.url)
                            }
                        }
                    }
                }
            }
        }

        // 2. Health & Calorie Budget Summary Card
        item {
            val cal = model.calorieBudgetState
            val animatedSteps by animateIntAsState(
                targetValue = model.steps,
                animationSpec = spring(dampingRatio = Spring.DampingRatioLowBouncy),
                label = "todaySteps",
            )
            NovaCard {
                SectionLabel("HEALTH & CALORIE BUDGET", NovaColors.Emerald)
                Text(
                    text = "Steps: $animatedSteps / ${model.stepGoal}   ·   " +
                        "Food: ${cal.consumedKcal} / ${cal.effectiveBudgetKcal} kcal",
                    style = MaterialTheme.typography.titleMedium,
                    color = NovaColors.TextPrimary,
                    modifier = Modifier.padding(top = 6.dp),
                )
                Text(
                    text = if (cal.isOverBudget) {
                        "Over calorie budget by ${-cal.remainingKcal} kcal"
                    } else {
                        "${cal.remainingKcal} kcal remaining today"
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = if (cal.isOverBudget) NovaColors.Red else NovaColors.Amber,
                    modifier = Modifier.padding(top = 4.dp),
                )
                val mealSummary =
                    cal.meals.joinToString("  ·  ") { meal ->
                        val icon = when (meal.status) {
                            MealCheckStatus.LOGGED -> "✓"
                            MealCheckStatus.DUE_NOW -> "!"
                            MealCheckStatus.DISMISSED -> "–"
                            MealCheckStatus.UPCOMING -> "○"
                        }
                        "$icon ${meal.timeLabel} ${meal.label}"
                    }
                Text(
                    text = mealSummary,
                    style = MaterialTheme.typography.bodySmall,
                    color = NovaColors.TextSecondary,
                    modifier = Modifier.padding(top = 6.dp),
                )
                Row(modifier = Modifier.padding(top = 8.dp)) {
                    PillButton(label = "Open Food App", color = NovaColors.Amber) {
                        state.openFoodLogger()
                    }
                    PillButton(
                        label = "Health Details →",
                        color = NovaColors.Teal,
                        modifier = Modifier.padding(start = 8.dp),
                    ) { state.setTab(TAB_HEALTH) }
                }
            }
        }

        // 3. Goal & Motivation Card
        item {
            NovaCard {
                Text(
                    text = "${model.goalTitle} · ${MotivationEngine.formatStreakLabel(model.streakDays)}",
                    style = MaterialTheme.typography.labelMedium,
                    color = NovaColors.Violet,
                )
                Text(
                    text = "${model.dailyMetricLabel}: ${model.dailyMetricToday} / ${model.dailyMetricTarget} today",
                    style = MaterialTheme.typography.titleLarge,
                    color = NovaColors.TextPrimary,
                    modifier = Modifier.padding(top = 4.dp),
                )
                Crossfade(
                    targetState = model.quote,
                    animationSpec = tween(350),
                    label = "todayQuote",
                ) { quote ->
                    Text(
                        text = "“$quote”",
                        style = MaterialTheme.typography.bodyMedium,
                        color = NovaColors.TextPrimary.copy(alpha = 0.8f),
                        modifier = Modifier.padding(top = 6.dp),
                    )
                }
                Row(modifier = Modifier.padding(top = 8.dp)) {
                    PillButton(label = "+1 ${model.dailyMetricLabel}", color = NovaColors.Emerald) {
                        state.incrementGoal(1)
                    }
                    PillButton(
                        label = "Next Quote ↻",
                        color = NovaColors.Violet,
                        modifier = Modifier.padding(start = 8.dp),
                    ) { state.nextQuote() }
                }
            }
        }

        // 4. Pin Widgets to Home Screen Card
        item {
            NovaCard {
                SectionLabel("HOME SCREEN WIDGETS")
                Text(
                    text = "Add these live widgets to your Android home screen (or long-press your home screen → Widgets → NOVA).",
                    style = MaterialTheme.typography.bodySmall,
                    color = NovaColors.TextSecondary,
                    modifier = Modifier.padding(top = 4.dp),
                )
                val widgets = state.widgetCatalog()
                widgets.forEach { (title, cls) ->
                    KeyValueRow(
                        key = title,
                        value = "",
                        modifier = Modifier.padding(top = 8.dp),
                        trailing = {
                            PillButton(label = "Pin Widget", color = NovaColors.Teal) {
                                state.pinWidget(cls, title)
                            }
                        },
                    )
                }
            }
        }
    }
}

@Composable
private fun ShimmerSection() {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(NovaColors.Card)
            .padding(14.dp)
            .animateContentSize(),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        ShimmerLine(fraction = 0.4f)
        ShimmerLine(fraction = 0.85f)
        ShimmerLine(fraction = 0.7f)
    }
}

@Composable
private fun ShimmerLine(fraction: Float) {
    work.buildora.healthsync.ui.components.ShimmerBox(
        modifier = Modifier
            .fillMaxWidth(fraction)
            .height(14.dp),
    )
}
