package work.buildora.healthsync.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import java.util.Locale
import work.buildora.healthsync.CustomTimetableTemplate
import work.buildora.healthsync.ui.NovaAppState
import work.buildora.healthsync.ui.NovaColors
import work.buildora.healthsync.ui.components.NovaCard
import work.buildora.healthsync.ui.components.PillButton
import work.buildora.healthsync.ui.components.SectionLabel
import work.buildora.healthsync.ui.components.ShimmerBox
import work.buildora.healthsync.ui.dialogs.AddLinkDialog
import work.buildora.healthsync.ui.dialogs.TimetableBlockDialog

private val DAY_NAMES = arrayOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")

@Composable
fun ScheduleScreen(state: NovaAppState) {
    val model = state.model
    // null = dialog closed; non-null = editing target (null target = new block)
    var blockEditorTarget by remember { mutableStateOf<CustomTimetableTemplate?>(null) }
    var blockEditorOpen by remember { mutableStateOf(false) }
    var showAddLinkDialog by remember { mutableStateOf(false) }

    if (blockEditorOpen) {
        TimetableBlockDialog(
            existing = blockEditorTarget,
            onDismiss = { blockEditorOpen = false },
            onSave = { existing, draft ->
                state.saveTimetableBlock(existing, draft)
                blockEditorOpen = false
            },
        )
    }
    if (showAddLinkDialog) {
        AddLinkDialog(
            onDismiss = { showAddLinkDialog = false },
            onSave = { label, url ->
                if (state.addQuickLink(label, url)) showAddLinkDialog = false
            },
        )
    }

    LazyColumn(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        contentPadding = PaddingValues(bottom = 16.dp),
    ) {
        if (model == null) {
            item { ScheduleShimmer() }
            return@LazyColumn
        }

        // 1. Today's timetable
        item {
            NovaCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = "TODAY'S TIMETABLE · ${model.date}",
                        style = MaterialTheme.typography.labelMedium,
                        color = NovaColors.Teal,
                        modifier = Modifier.weight(1f),
                    )
                    PillButton(label = "+ Add Block", color = NovaColors.Emerald) {
                        blockEditorTarget = null
                        blockEditorOpen = true
                    }
                }
                if (!model.sprintBuild.isNullOrBlank()) {
                    Text(
                        text = model.sprintBuild,
                        style = MaterialTheme.typography.bodyMedium,
                        color = NovaColors.TextPrimary.copy(alpha = 0.8f),
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
                val activeId = model.timetableState.activeBlock?.id
                model.timetableState.allBlocks.forEach { block ->
                    val isActive = block.id == activeId
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 8.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(
                                if (isActive) NovaColors.CardActive else NovaColors.ShellElevated,
                            )
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                    ) {
                        val topLabel =
                            if (isActive) "NOW · ${block.startLocal}–${block.endLocal} · ${block.title}"
                            else if (block.done) "✓ ${block.startLocal}–${block.endLocal} · ${block.title}"
                            else "${block.startLocal}–${block.endLocal} · ${block.title}"
                        Text(
                            text = topLabel,
                            style = MaterialTheme.typography.titleMedium,
                            color = when {
                                isActive -> NovaColors.Teal
                                block.done -> NovaColors.TextMuted
                                else -> NovaColors.TextPrimary
                            },
                        )
                        Text(
                            text = block.subtitle,
                            style = MaterialTheme.typography.bodySmall,
                            color = NovaColors.TextSecondary,
                            modifier = Modifier.padding(top = 2.dp),
                        )
                        if (block.links.isNotEmpty()) {
                            LazyRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                modifier = Modifier.padding(top = 6.dp),
                            ) {
                                items(block.links.size) { index ->
                                    val link = block.links[index]
                                    PillButton(label = "${link.label} ↗", color = NovaColors.Blue) {
                                        state.openLink(link.url)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // 2. Custom recurring timetable
        item {
            val customTemplates = state.customTemplates()
            NovaCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = "CUSTOM RECURRING TIMETABLE (${customTemplates.size})",
                        style = MaterialTheme.typography.labelMedium,
                        color = NovaColors.Blue,
                        modifier = Modifier.weight(1f),
                    )
                    PillButton(label = "+ New", color = NovaColors.Blue) {
                        blockEditorTarget = null
                        blockEditorOpen = true
                    }
                }
                if (customTemplates.isEmpty()) {
                    Text(
                        text = "Showing default starter blocks. Tap + Add Block above or customize on personal.buildora.work/plan to own every time slot and link.",
                        style = MaterialTheme.typography.bodySmall,
                        color = NovaColors.TextSecondary,
                        modifier = Modifier.padding(top = 6.dp),
                    )
                } else {
                    customTemplates.forEach { tpl ->
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 8.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(NovaColors.ShellElevated)
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                        ) {
                            val daysStr = tpl.days.sorted().joinToString(",") {
                                DAY_NAMES.getOrElse(it) { "" }
                            }
                            Text(
                                text = "${tpl.startLocal} · ${tpl.title} (${tpl.durationMinutes}m)",
                                style = MaterialTheme.typography.titleMedium,
                                color = NovaColors.TextPrimary,
                            )
                            Text(
                                text = "${tpl.kind.uppercase(Locale.US)} · $daysStr",
                                style = MaterialTheme.typography.bodySmall,
                                color = NovaColors.TextSecondary,
                                modifier = Modifier.padding(top = 2.dp),
                            )
                            Row(modifier = Modifier.padding(top = 6.dp)) {
                                PillButton(label = "Edit", color = NovaColors.Teal) {
                                    blockEditorTarget = tpl
                                    blockEditorOpen = true
                                }
                                PillButton(
                                    label = "Delete",
                                    color = NovaColors.Red,
                                    modifier = Modifier.padding(start = 8.dp),
                                ) { state.deleteTimetableBlock(tpl) }
                            }
                        }
                    }
                }
            }
        }

        // 3. Open tasks
        if (model.todos.isNotEmpty()) {
            item {
                NovaCard {
                    SectionLabel("OPEN TASKS", NovaColors.Violet)
                    model.todos.forEach { todo ->
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 8.dp),
                        ) {
                            Text(
                                text = "[${todo.priority}] ${todo.text}",
                                style = MaterialTheme.typography.bodyMedium,
                                color = NovaColors.TextPrimary,
                                modifier = Modifier.weight(1f),
                            )
                            PillButton(label = "Focus ↗", color = NovaColors.Violet) {
                                state.openLink(todo.url)
                            }
                        }
                    }
                }
            }
        }

        // 4. Quick links
        item {
            val customUrls = state.customQuickLinkUrls()
            NovaCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = "QUICK LINKS",
                        style = MaterialTheme.typography.labelMedium,
                        color = NovaColors.Blue,
                        modifier = Modifier.weight(1f),
                    )
                    PillButton(label = "+ Add Link", color = NovaColors.Teal) {
                        showAddLinkDialog = true
                    }
                }
                model.quickLinks.forEach { link ->
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 8.dp),
                    ) {
                        Text(
                            text = "${link.label}\n${link.url}",
                            style = MaterialTheme.typography.bodySmall,
                            color = NovaColors.TextPrimary,
                            modifier = Modifier.weight(1f),
                        )
                        if (link.url in customUrls) {
                            PillButton(label = "Remove", color = NovaColors.Red) {
                                state.removeQuickLink(link.url)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ScheduleShimmer() {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(NovaColors.Card)
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        ShimmerBox(
            Modifier
                .fillMaxWidth(0.5f)
                .height(14.dp),
        )
        ShimmerBox(
            Modifier
                .fillMaxWidth(0.9f)
                .height(44.dp),
        )
        ShimmerBox(
            Modifier
                .fillMaxWidth(0.75f)
                .height(44.dp),
        )
    }
}
