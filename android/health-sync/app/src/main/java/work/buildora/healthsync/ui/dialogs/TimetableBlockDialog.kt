package work.buildora.healthsync.ui.dialogs

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import work.buildora.healthsync.CustomTimetableTemplate
import work.buildora.healthsync.ui.BlockDraft
import work.buildora.healthsync.ui.NovaColors

private val BLOCK_KINDS = listOf("focus", "work", "study", "health", "meal", "event")
private val DAY_LABELS = listOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")

/**
 * Add/Edit recurring timetable block — mirrors the legacy dialog exactly:
 * title, subtitle, start HH:MM, duration, kind, weekday toggles, link.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TimetableBlockDialog(
    existing: CustomTimetableTemplate?,
    onDismiss: () -> Unit,
    onSave: (existing: CustomTimetableTemplate?, draft: BlockDraft) -> Unit,
) {
    var title by remember { mutableStateOf(existing?.title ?: "") }
    var subtitle by remember { mutableStateOf(existing?.subtitle ?: "") }
    var start by remember { mutableStateOf(existing?.startLocal ?: "09:00") }
    var duration by remember { mutableStateOf((existing?.durationMinutes ?: 60).toString()) }
    var kind by remember { mutableStateOf(existing?.kind ?: "focus") }
    var linkLabel by remember { mutableStateOf(existing?.links?.firstOrNull()?.label ?: "") }
    var linkUrl by remember { mutableStateOf(existing?.links?.firstOrNull()?.url ?: "") }
    var selectedDays by remember {
        mutableStateOf((existing?.days ?: listOf(1, 2, 3, 4, 5)).toSet())
    }
    var kindMenuOpen by remember { mutableStateOf(false) }
    var inlineError by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(
                if (existing == null) "Add Timetable Block" else "Edit Timetable Block",
                color = NovaColors.TextPrimary,
            )
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Block title (e.g. Deep Focus)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = subtitle,
                    onValueChange = { subtitle = it },
                    label = { Text("Subtitle / goal (optional)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = start,
                    onValueChange = { start = it },
                    label = { Text("Start HH:MM (e.g. 09:00)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = duration,
                    onValueChange = { duration = it.filter { c -> c.isDigit() } },
                    label = { Text("Duration in minutes (5-720)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                ExposedDropdownMenuBox(
                    expanded = kindMenuOpen,
                    onExpandedChange = { kindMenuOpen = it },
                ) {
                    OutlinedTextField(
                        value = kind,
                        onValueChange = {},
                        readOnly = true,
                        label = { Text("Block kind") },
                        trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(kindMenuOpen) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .menuAnchor(),
                    )
                    ExposedDropdownMenu(
                        expanded = kindMenuOpen,
                        onDismissRequest = { kindMenuOpen = false },
                    ) {
                        BLOCK_KINDS.forEach { option ->
                            DropdownMenuItem(
                                text = { Text(option) },
                                onClick = {
                                    kind = option
                                    kindMenuOpen = false
                                },
                            )
                        }
                    }
                }
                Text(
                    "Repeats on",
                    style = MaterialTheme.typography.labelMedium,
                    color = NovaColors.TextSecondary,
                )
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    DAY_LABELS.take(4).forEachIndexed { index, label ->
                        FilterChip(
                            selected = index in selectedDays,
                            onClick = {
                                selectedDays =
                                    if (index in selectedDays) selectedDays - index
                                    else selectedDays + index
                            },
                            label = { Text(label) },
                        )
                    }
                }
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    DAY_LABELS.drop(4).forEachIndexed { offset, label ->
                        val index = offset + 4
                        FilterChip(
                            selected = index in selectedDays,
                            onClick = {
                                selectedDays =
                                    if (index in selectedDays) selectedDays - index
                                    else selectedDays + index
                            },
                            label = { Text(label) },
                        )
                    }
                }
                OutlinedTextField(
                    value = linkLabel,
                    onValueChange = { linkLabel = it },
                    label = { Text("Action link label (optional)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = linkUrl,
                    onValueChange = { linkUrl = it },
                    label = { Text("Link URL (https://... or /plan)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                inlineError?.let {
                    Text(it, color = NovaColors.Red, style = MaterialTheme.typography.bodySmall)
                }
            }
        },
        confirmButton = {
            TextButton(onClick = {
                val rawDuration = duration.toIntOrNull() ?: 60
                val draft = BlockDraft(
                    title = title.trim(),
                    subtitle = subtitle,
                    startLocal = start.trim(),
                    durationMinutesRaw = rawDuration,
                    days = selectedDays.sorted(),
                    kind = BLOCK_KINDS.getOrElse(BLOCK_KINDS.indexOf(kind)) { "focus" },
                    linkLabel = linkLabel.trim(),
                    linkUrl = linkUrl.trim(),
                )
                val error = draft.validate()
                if (error != null) {
                    inlineError = error
                } else {
                    onSave(existing, draft)
                }
            }) { Text("Save", color = NovaColors.Teal) }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel", color = NovaColors.TextSecondary)
            }
        },
    )
}
