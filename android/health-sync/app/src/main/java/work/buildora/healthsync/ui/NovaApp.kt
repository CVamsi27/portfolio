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
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.DateRange
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Star
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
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
    val icon: androidx.compose.ui.graphics.vector.ImageVector,
    val selectedIcon: androidx.compose.ui.graphics.vector.ImageVector,
)

private val TABS = listOf(
    NovaTab("Today", Icons.Outlined.Home, Icons.Filled.Home),
    NovaTab("Schedule", Icons.Outlined.DateRange, Icons.Filled.DateRange),
    NovaTab("Health", Icons.Outlined.FavoriteBorder, Icons.Filled.Favorite),
    NovaTab("Goals", Icons.Outlined.Star, Icons.Filled.Star),
    NovaTab("Setup", Icons.Outlined.Settings, Icons.Filled.Settings),
)

/** App shell: header, animated status banner, tab bar, animated tab bodies. */
@OptIn(ExperimentalMaterial3Api::class)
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
            // Edge-to-edge is enabled in the activity: keep every screen's
            // content clear of the status bar, camera cutout, and nav bar
            // while the shell background still paints under them.
            .windowInsetsPadding(WindowInsets.safeDrawing)
            .padding(horizontal = 16.dp),
    ) {
        Spacer(Modifier.padding(top = 10.dp))
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    text = greeting(),
                    style = MaterialTheme.typography.labelMedium,
                    color = NovaColors.TextSecondary,
                )
                Text(
                    text = "NOVA",
                    style = MaterialTheme.typography.headlineMedium,
                    color = NovaColors.Teal,
                    fontWeight = FontWeight.Black,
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

        // Drag down anywhere to sync: Health Connect reads, cloud sync,
        // widget refresh, and the dashboard model all re-run.
        PullToRefreshBox(
            isRefreshing = state.busy,
            onRefresh = { state.syncAll() },
            modifier = Modifier.weight(1f),
        ) {
            AnimatedContent(
                targetState = state.activeTab,
                transitionSpec = {
                    val direction = if (targetState > initialState) 1 else -1
                    (slideInHorizontally(tween(260)) { direction * it / 3 } + fadeIn(tween(260))) togetherWith
                        (slideOutHorizontally(tween(200)) { -direction * it / 3 } + fadeOut(tween(160)))
                },
                label = "novaTabContent",
                modifier = Modifier.fillMaxSize(),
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
                    androidx.compose.material3.Icon(
                        imageVector = if (selected) tab.selectedIcon else tab.icon,
                        contentDescription = tab.label,
                        tint = if (selected) NovaColors.Teal else NovaColors.TextMuted,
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

/** Time-aware greeting for the shell header. */
private fun greeting(): String {
    val hour = java.time.LocalTime.now().hour
    val day = java.time.LocalDate.now().dayOfWeek
        .getDisplayName(java.time.format.TextStyle.FULL, java.util.Locale.US)
    val part = when (hour) {
        in 5..11 -> "Good morning"
        in 12..16 -> "Good afternoon"
        in 17..21 -> "Good evening"
        else -> "Late night focus"
    }
    return "$part · $day"
}
