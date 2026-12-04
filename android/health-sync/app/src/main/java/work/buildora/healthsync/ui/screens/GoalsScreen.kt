package work.buildora.healthsync.ui.screens

import androidx.compose.animation.Crossfade
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateIntAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import work.buildora.healthsync.MotivationEngine
import work.buildora.healthsync.ui.NovaAppState
import work.buildora.healthsync.ui.NovaColors
import work.buildora.healthsync.ui.components.NovaCard
import work.buildora.healthsync.ui.components.PillButton
import work.buildora.healthsync.ui.components.SectionLabel

private const val GOALS_URL = "https://personal.buildora.work/goal"

@Composable
fun GoalsScreen(state: NovaAppState) {
    val model = state.model
    LazyColumn(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        contentPadding = PaddingValues(bottom = 16.dp),
    ) {
        if (model == null) {
            item { GoalsShimmer() }
            return@LazyColumn
        }

        // 1. Personal goal & streak
        item {
            val animatedMetric by animateIntAsState(
                targetValue = model.dailyMetricToday,
                animationSpec = spring(dampingRatio = Spring.DampingRatioLowBouncy),
                label = "goalMetric",
            )
            NovaCard(active = true) {
                SectionLabel("PERSONAL GOAL & STREAK")
                Text(
                    text = model.goalTitle,
                    style = MaterialTheme.typography.headlineSmall,
                    color = NovaColors.TextPrimary,
                    modifier = Modifier.padding(top = 4.dp),
                )
                Text(
                    text = model.goalWhy,
                    style = MaterialTheme.typography.bodyMedium,
                    color = NovaColors.TextPrimary.copy(alpha = 0.8f),
                    modifier = Modifier.padding(top = 4.dp),
                )
                Text(
                    text = "${MotivationEngine.formatStreakLabel(model.streakDays)}   ·   " +
                        "Milestones: ${model.milestonesDone}/${model.milestonesTotal}",
                    style = MaterialTheme.typography.titleMedium,
                    color = NovaColors.Violet,
                    modifier = Modifier.padding(top = 8.dp),
                )
                model.nextMilestone?.let {
                    Text(
                        text = "Next milestone: $it",
                        style = MaterialTheme.typography.bodySmall,
                        color = NovaColors.TextSecondary,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
                Text(
                    text = "${model.dailyMetricLabel}: $animatedMetric / ${model.dailyMetricTarget} today",
                    style = MaterialTheme.typography.titleLarge,
                    color = NovaColors.Emerald,
                    modifier = Modifier.padding(top = 10.dp),
                )
                Row(modifier = Modifier.padding(top = 8.dp)) {
                    PillButton(label = "-1", color = NovaColors.TextSecondary) {
                        state.incrementGoal(-1)
                    }
                    PillButton(
                        label = "+1 ${model.dailyMetricLabel}",
                        color = NovaColors.Emerald,
                        modifier = Modifier.padding(start = 8.dp),
                    ) { state.incrementGoal(1) }
                    PillButton(
                        label = "Open Goal Page ↗",
                        color = NovaColors.Teal,
                        modifier = Modifier.padding(start = 8.dp),
                    ) { state.openLink(GOALS_URL) }
                }
            }
        }

        // 2. Motivation machine
        item {
            NovaCard {
                SectionLabel("MOTIVATION MACHINE", NovaColors.Violet)
                Crossfade(
                    targetState = model.quote,
                    animationSpec = tween(400),
                    label = "goalQuote",
                ) { quote ->
                    Text(
                        text = "“$quote”",
                        style = MaterialTheme.typography.titleLarge,
                        color = NovaColors.TextPrimary,
                        modifier = Modifier.padding(top = 6.dp),
                    )
                }
                Row(modifier = Modifier.padding(top = 10.dp)) {
                    PillButton(label = "Next Quote ↻", color = NovaColors.Violet) {
                        state.nextQuote()
                    }
                    PillButton(
                        label = "+ Add Personal Reminder",
                        color = NovaColors.Teal,
                        modifier = Modifier.padding(start = 8.dp),
                    ) { state.requestAddMotivation() }
                }
                Text(
                    text = "Your Motivation Deck (${model.quoteDeck.size})",
                    style = MaterialTheme.typography.labelMedium,
                    color = NovaColors.TextSecondary,
                    modifier = Modifier.padding(top = 12.dp),
                )
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 6.dp)
                        .animateContentSize(),
                ) {
                    model.quoteDeck.forEach { q ->
                        Text(
                            text = "• $q",
                            style = MaterialTheme.typography.bodySmall,
                            color = NovaColors.TextPrimary.copy(alpha = 0.8f),
                            modifier = Modifier.padding(top = 6.dp),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun GoalsShimmer() {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        work.buildora.healthsync.ui.components.ShimmerBox(
            Modifier
                .fillMaxWidth(0.5f)
                .height(16.dp),
        )
        work.buildora.healthsync.ui.components.ShimmerBox(
            Modifier
                .fillMaxWidth(0.8f)
                .height(22.dp),
        )
        work.buildora.healthsync.ui.components.ShimmerBox(
            Modifier
                .fillMaxWidth(0.65f)
                .height(16.dp),
        )
    }
}
