package work.buildora.healthsync.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import work.buildora.healthsync.ui.components.AnimatedProgressBar
import work.buildora.healthsync.ui.components.PillButton
import work.buildora.healthsync.ui.screens.GoalsScreen
import work.buildora.healthsync.ui.screens.HealthScreen
import work.buildora.healthsync.ui.screens.ScheduleScreen
import work.buildora.healthsync.ui.screens.SetupScreen
import work.buildora.healthsync.ui.screens.TodayScreen
import work.buildora.healthsync.ui.screens.UpdateBanner

private data class NovaTab(
    val label: String,
    val glyph: String,
)

private val TABS = listOf(
    NovaTab("Today", "◉"),
    NovaTab("Schedule", "▦"),
    NovaTab("Health", "♥"),
    NovaTab("Goals", "✦"),
    NovaTab("Setup", "⚙"),
)

/** App shell: header, animated status banner, tab bar, animated tab bodies. */
@Composable
fun NovaApp(state: NovaAppState) {
    if (state.showMotivationDialog) {
        work.buildora.healthsync.ui.dialogs.AddMotivationDialog(
            onDismiss = { state.showMotivationDialog = false },
            onSave = {
                state.addMotivation(it)
                state.showMotivationDialog = false
            },
        )
    }
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(NovaColors.Shell)
            .padding(horizontal = 16.dp),
    ) {
        Spacer(Modifier.padding(top = 14.dp))
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    text = "NOVA",
                    style = MaterialTheme.typography.headlineMedium,
                    color = NovaColors.Teal,
                    fontWeight = FontWeight.Black,
                )
                Text(
                    text = "Timetable · Health Connect · Goals & Boost",
                    style = MaterialTheme.typography.bodySmall,
                    color = NovaColors.TextSecondary,
                )
            }
            PillButton(
                label = "↻ Sync All",
                color = NovaColors.Teal,
                enabled = !state.busy,
            ) { state.syncAll() }
        }

        AnimatedVisibility(
            visible = state.statusMessage != null,
            enter = expandVertically(tween(220)) + fadeIn(tween(220)),
            exit = shrinkVertically(tween(180)) + fadeOut(tween(180)),
        ) {
            Text(
                text = state.statusMessage.orEmpty(),
                style = MaterialTheme.typography.bodySmall,
                color = NovaColors.TextPrimary.copy(alpha = 0.85f),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 10.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(NovaColors.Card)
                    .padding(horizontal = 12.dp, vertical = 8.dp),
            )
        }

        // Compact self-update banner (full card lives in Setup).
        UpdateBanner(state)

        TabBar(state)

        AnimatedContent(
            targetState = state.activeTab,
            transitionSpec = {
                val direction = if (targetState > initialState) 1 else -1
                (slideInHorizontally(tween(260)) { direction * it / 3 } + fadeIn(tween(260))) togetherWith
                    (slideOutHorizontally(tween(200)) { -direction * it / 3 } + fadeOut(tween(160)))
            },
            label = "novaTabContent",
            modifier = Modifier.weight(1f),
        ) { tab ->
            when (tab) {
                0 -> TodayScreen(state)
                1 -> ScheduleScreen(state)
                2 -> HealthScreen(state)
                3 -> GoalsScreen(state)
                else -> SetupScreen(state)
            }
        }
    }
}

@Composable
private fun TabBar(state: NovaAppState) {
    NavigationBar(
        containerColor = NovaColors.Shell,
        tonalElevation = 0.dp,
        modifier = Modifier.padding(vertical = 6.dp),
    ) {
        TABS.forEachIndexed { index, tab ->
            val selected = state.activeTab == index
            NavigationBarItem(
                selected = selected,
                onClick = { state.setTab(index) },
                enabled = true,
                icon = {
                    Text(
                        text = tab.glyph,
                        style = MaterialTheme.typography.titleLarge,
                        color = if (selected) NovaColors.Teal else NovaColors.TextMuted,
                    )
                },
                label = {
                    Text(
                        text = tab.label,
                        style = MaterialTheme.typography.labelSmall,
                        color = if (selected) NovaColors.Teal else NovaColors.TextMuted,
                    )
                },
                colors = NavigationBarItemDefaults.colors(
                    indicatorColor = NovaColors.Teal.copy(alpha = 0.16f),
                ),
            )
        }
    }
}

/** Small inline sync status used by a few long operations. */
@Composable
fun BusyStrip(visible: Boolean) {
    AnimatedVisibility(visible = visible) {
        AnimatedProgressBar(percent = 100f, color = NovaColors.Teal.copy(alpha = 0.5f), height = 2.dp)
    }
}
