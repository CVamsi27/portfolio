package work.buildora.healthsync.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import work.buildora.healthsync.HealthReader
import work.buildora.healthsync.ui.NovaAppState
import work.buildora.healthsync.ui.NovaColors
import work.buildora.healthsync.ui.components.AnimatedProgressBar
import work.buildora.healthsync.ui.components.NovaCard
import work.buildora.healthsync.ui.components.PillButton
import work.buildora.healthsync.ui.components.SectionLabel
import work.buildora.healthsync.ui.components.StatChip
import work.buildora.healthsync.ui.components.StatusDot
import work.buildora.healthsync.ui.dialogs.ResetPairingDialog
import work.buildora.healthsync.update.UpdateState

/** Full-width tonal action button (legacy full-width Button equivalent). */
@Composable
private fun ActionButton(label: String, modifier: Modifier = Modifier, enabled: Boolean = true, onClick: () -> Unit) {
    Row(modifier = modifier.fillMaxWidth()) {
        PillButton(label = label, color = NovaColors.Teal, enabled = enabled, modifier = Modifier.fillMaxWidth()) {
            onClick()
        }
    }
}

@Composable
private fun PermissionRow(ok: Boolean, label: String) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 6.dp),
    ) {
        StatusDot(color = if (ok) NovaColors.Emerald else NovaColors.Amber)
        Text(
            text = label,
            style = MaterialTheme.typography.bodyMedium,
            color = NovaColors.TextPrimary.copy(alpha = 0.85f),
            modifier = Modifier
                .weight(1f)
                .padding(start = 8.dp),
        )
        StatChip(
            label = if (ok) "Granted" else "Needed",
            color = if (ok) NovaColors.Emerald else NovaColors.Amber,
        )
    }
}

/** Compact update banner under the status strip (shell-level). */
@Composable
fun UpdateBanner(state: NovaAppState) {
    val update = state.updateState
    val visible = update is UpdateState.Available || update is UpdateState.Ready
    AnimatedVisibility(
        visible = visible,
        enter = expandVertically() + fadeIn(),
        exit = shrinkVertically() + fadeOut(),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 8.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(NovaColors.Teal.copy(alpha = 0.14f))
                .padding(horizontal = 12.dp, vertical = 8.dp),
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    text = when (val u = update) {
                        is UpdateState.Available -> "NOVA Companion v${u.version} available"
                        is UpdateState.Ready -> "v${u.version} downloaded — ready to install"
                        else -> ""
                    },
                    style = MaterialTheme.typography.labelLarge,
                    color = NovaColors.Teal,
                )
                if (update is UpdateState.Ready) {
                    Text(
                        text = "The system installer will open; confirm to replace NOVA.",
                        style = MaterialTheme.typography.bodySmall,
                        color = NovaColors.TextSecondary,
                    )
                }
            }
            PillButton(
                label = if (update is UpdateState.Ready) "Install now" else "Update",
                color = NovaColors.Teal,
                strong = true,
            ) {
                when (update) {
                    is UpdateState.Ready -> state.installStagedUpdate()
                    is UpdateState.Available -> {
                        state.setTab(4)
                        state.downloadAndStageUpdate()
                    }
                    else -> Unit
                }
            }
        }
    }
}

@Composable
fun SetupScreen(state: NovaAppState) {
    var showResetDialog by remember { mutableStateOf(false) }

    if (showResetDialog) {
        ResetPairingDialog(
            onDismiss = { showResetDialog = false },
            onReset = { state.resetPairing() },
        )
    }

    LazyColumn(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        contentPadding = PaddingValues(bottom = 16.dp),
    ) {
        // 1. Permissions & background sync
        item {
            val coreOk = state.grantedPermissions.containsAll(HealthReader.corePermissions)
            val nutrOk = HealthReader.nutritionPermission in state.grantedPermissions
            val bgSupported = state.backgroundReadSupported()
            val bgOk = HealthReader.backgroundReadPermission in state.grantedPermissions
            val notifOk = state.notificationPermissionGranted()
            val exactOk = state.exactAlarmsGranted()

            NovaCard(active = true) {
                SectionLabel("PERMISSIONS & BACKGROUND SYNC")
                Column(Modifier.padding(top = 6.dp)) {
                    PermissionRow(coreOk, "Health Connect Core (Steps/Weight/Sleep)")
                    PermissionRow(nutrOk, "Health Connect Nutrition (Food Calories)")
                    PermissionRow(
                        bgOk,
                        if (bgSupported) "Background Health Read (auto widget sync)" else "Background Health Read (not supported on this Health Connect version)",
                    )
                    PermissionRow(notifOk, "Notifications (2p/6p/9p Meals)")
                    PermissionRow(exactOk, "Exact Timetable Alarms")
                }
                Column(
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.padding(top = 8.dp),
                ) {
                    ActionButton("Grant Health Connect permissions (incl. Nutrition)") {
                        if (state.canRequestHealthPermissions()) {
                            state.requestHealthPermissions()
                        } else {
                            state.openHealthConnectPlayStore()
                        }
                    }
                    if (android.os.Build.VERSION.SDK_INT >= 33 && !notifOk) {
                        ActionButton("Allow Meal & Timetable Notifications") {
                            state.requestNotificationPermission()
                        }
                    }
                    if (android.os.Build.VERSION.SDK_INT >= 31 && !exactOk) {
                        ActionButton("Allow Exact Alarms (for 2pm/6pm/9pm & Timetable ticks)") {
                            state.requestExactAlarms()
                        }
                    }
                }
                Column(Modifier.padding(top = 6.dp)) {
                    SetupToggle(
                        label = "Meal logging reminders (2pm Lunch, 6pm Snacks, 9pm Dinner)",
                        checked = state.store.mealRemindersEnabled,
                        onToggle = { state.toggleMealReminders(it) },
                    )
                    SetupToggle(
                        label = "Timetable block transition notifications",
                        checked = state.store.timetableAlertsEnabled,
                        onToggle = { state.toggleTimetableAlerts(it) },
                    )
                    SetupToggle(
                        label = "Morning & evening goal motivation nudges",
                        checked = state.store.motivationRemindersEnabled,
                        onToggle = { state.toggleMotivationReminders(it) },
                    )
                }
                Column(
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.padding(top = 8.dp),
                ) {
                    ActionButton("Test 2pm Meal Notification Now") { state.testMealNotification() }
                    ActionButton("Test Timetable Notification Now") { state.testTimetableNotification() }
                }
            }
        }

        // 2. NOVA cloud pairing & sync
        item {
            NovaCard {
                SectionLabel("NOVA CLOUD PAIRING & SYNC")
                Text(
                    text = state.pairingNotice ?: "",
                    style = MaterialTheme.typography.bodyMedium,
                    color = NovaColors.TextPrimary,
                    modifier = Modifier.padding(top = 6.dp),
                )
                Column(
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.padding(top = 6.dp),
                ) {
                    ActionButton("Pair with NOVA", enabled = !state.busy) { state.pairWithNova() }
                    ActionButton("Check connection", enabled = !state.busy) { state.checkConnection() }
                    ActionButton("Sync now (Health + Widgets)", enabled = !state.busy) { state.syncNow() }
                    ActionButton("Open NOVA Health → Connections") { state.openConnectionsPage() }
                    ActionButton("Privacy and permissions") { state.openPrivacy() }
                    ActionButton("Reset local pairing") { showResetDialog = true }
                }
            }
        }

        // 3. App version & self-update
        item {
            NovaCard {
                SectionLabel("APP VERSION & UPDATES", NovaColors.Violet)
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 6.dp),
                ) {
                    Text(
                        text = "NOVA Companion",
                        style = MaterialTheme.typography.bodyMedium,
                        color = NovaColors.TextSecondary,
                        modifier = Modifier.weight(1f),
                    )
                    Text(
                        text = "v${state.appVersion}",
                        style = MaterialTheme.typography.titleMedium,
                        color = NovaColors.TextPrimary,
                        fontWeight = FontWeight.Bold,
                    )
                }
                UpdateStateBlock(state)
            }
        }
    }
}

@Composable
private fun SetupToggle(label: String, checked: Boolean, onToggle: (Boolean) -> Unit) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp),
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodyMedium,
            color = NovaColors.TextPrimary,
            modifier = Modifier.weight(1f),
        )
        Switch(
            checked = checked,
            onCheckedChange = onToggle,
            colors = SwitchDefaults.colors(checkedTrackColor = NovaColors.Teal),
        )
    }
}

@Composable
private fun UpdateStateBlock(state: NovaAppState) {
    when (val update = state.updateState) {
        is UpdateState.Checking -> {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.padding(top = 8.dp),
            ) {
                CircularProgressIndicator(
                    color = NovaColors.Teal,
                    strokeWidth = 2.dp,
                    modifier = Modifier.padding(6.dp),
                )
                Text(
                    "Checking GitHub Releases…",
                    style = MaterialTheme.typography.bodySmall,
                    color = NovaColors.TextSecondary,
                )
            }
        }
        is UpdateState.UpToDate -> {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.padding(top = 8.dp),
            ) {
                StatusDot(color = NovaColors.Emerald)
                Text(
                    "You're on the latest release.",
                    style = MaterialTheme.typography.bodySmall,
                    color = NovaColors.Emerald,
                    modifier = Modifier.padding(start = 8.dp),
                )
            }
        }
        is UpdateState.Available -> {
            Column(Modifier.padding(top = 8.dp)) {
                Text(
                    text = "v${update.version} · ${formatBytes(update.sizeBytes)} available",
                    style = MaterialTheme.typography.bodyMedium,
                    color = NovaColors.Teal,
                )
                Text(
                    text = "Timetable widgets, meal reminders & Health Connect sync — improved with every release.",
                    style = MaterialTheme.typography.bodySmall,
                    color = NovaColors.TextSecondary,
                    modifier = Modifier.padding(top = 2.dp),
                )
                Row(modifier = Modifier.padding(top = 8.dp)) {
                    PillButton(label = "Download update", color = NovaColors.Teal, strong = true) {
                        state.downloadAndStageUpdate()
                    }
                }
            }
        }
        is UpdateState.Downloading -> {
            Column(Modifier.padding(top = 8.dp)) {
                Text(
                    text = "Downloading v${update.version}… ${update.percent}%",
                    style = MaterialTheme.typography.bodySmall,
                    color = NovaColors.TextSecondary,
                )
                AnimatedProgressBar(
                    percent = update.percent.toFloat(),
                    modifier = Modifier.padding(top = 6.dp),
                )
            }
        }
        is UpdateState.Ready -> {
            Column(Modifier.padding(top = 8.dp)) {
                Text(
                    text = "v${update.version} downloaded (${formatBytes(update.file.length())}).",
                    style = MaterialTheme.typography.bodySmall,
                    color = NovaColors.Emerald,
                )
                Row(modifier = Modifier.padding(top = 8.dp)) {
                    PillButton(label = "Install now", color = NovaColors.Teal, strong = true) {
                        state.installStagedUpdate()
                    }
                }
            }
        }
        is UpdateState.Failed -> {
            Column(Modifier.padding(top = 8.dp)) {
                Text(
                    text = update.message,
                    style = MaterialTheme.typography.bodySmall,
                    color = NovaColors.Red,
                )
                Row(modifier = Modifier.padding(top = 8.dp)) {
                    PillButton(label = "Retry", color = NovaColors.Teal) { state.checkForUpdate() }
                    PillButton(
                        label = "Dismiss",
                        color = NovaColors.TextSecondary,
                        modifier = Modifier.padding(start = 8.dp),
                    ) { state.dismissUpdateError() }
                }
            }
        }
        UpdateState.Idle -> {
            Row(modifier = Modifier.padding(top = 8.dp)) {
                PillButton(label = "Check for updates", color = NovaColors.Violet, enabled = !state.busy) {
                    state.checkForUpdate()
                }
            }
        }
    }
}

private fun formatBytes(bytes: Long): String =
    if (bytes >= 1_000_000) "${"%.1f".format(bytes / 1_000_000f)} MB"
    else "${(bytes / 1000).coerceAtLeast(1)} KB"
