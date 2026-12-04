package work.buildora.healthsync.ui.dialogs

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.AlertDialog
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
import work.buildora.healthsync.InstalledFoodApp
import work.buildora.healthsync.ui.NovaColors

@Composable
fun AddLinkDialog(
    onDismiss: () -> Unit,
    onSave: (label: String, url: String) -> Unit,
) {
    var label by remember { mutableStateOf("") }
    var url by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add Quick Link to Widgets", color = NovaColors.TextPrimary) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = label,
                    onValueChange = { label = it },
                    label = { Text("Label (e.g. YC Startup Board)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = url,
                    onValueChange = { url = it },
                    label = { Text("https://...") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { onSave(label, url) }) { Text("Save", color = NovaColors.Teal) }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel", color = NovaColors.TextSecondary) }
        },
    )
}

@Composable
fun AddMotivationDialog(
    onDismiss: () -> Unit,
    onSave: (text: String) -> Unit,
) {
    var text by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add Personal Reminder", color = NovaColors.TextPrimary) },
        text = {
            OutlinedTextField(
                value = text,
                onValueChange = { text = it },
                label = { Text("Why this goal matters to me…") },
                modifier = Modifier.fillMaxWidth(),
            )
        },
        confirmButton = {
            TextButton(onClick = { onSave(text.trim()) }) { Text("Add", color = NovaColors.Teal) }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel", color = NovaColors.TextSecondary) }
        },
    )
}

/** Legacy "Choose Preferred Food Logger" list dialog. */
@Composable
fun FoodAppPickerDialog(
    apps: List<InstalledFoodApp>,
    emptyNotice: String,
    onDismiss: () -> Unit,
    onPick: (InstalledFoodApp) -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Choose Preferred Food Logger", color = NovaColors.TextPrimary) },
        text = {
            if (apps.isEmpty()) {
                Text(
                    emptyNotice,
                    style = MaterialTheme.typography.bodySmall,
                    color = NovaColors.TextSecondary,
                )
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    apps.forEach { app ->
                        TextButton(onClick = { onPick(app); onDismiss() }) {
                            Text(app.label, color = NovaColors.TextPrimary)
                        }
                    }
                }
            }
        },
        confirmButton = {},
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel", color = NovaColors.TextSecondary) }
        },
    )
}

/** Legacy reset-pairing confirmation. */
@Composable
fun ResetPairingDialog(
    onDismiss: () -> Unit,
    onReset: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Reset local pairing?", color = NovaColors.TextPrimary) },
        text = {
            Text(
                "First disconnect this device in NOVA Health → Connections. Reset removes this phone's credential and sync checkpoint; uploaded records stay in your account.",
                style = MaterialTheme.typography.bodyMedium,
                color = NovaColors.TextSecondary,
            )
        },
        confirmButton = {
            TextButton(onClick = { onReset(); onDismiss() }) {
                Text("Reset", color = NovaColors.Red)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel", color = NovaColors.TextSecondary) }
        },
    )
}
