package work.buildora.healthsync.ui.screens

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import java.util.Locale
import work.buildora.healthsync.MealCheckStatus
import work.buildora.healthsync.ui.NovaAppState
import work.buildora.healthsync.ui.NovaColors
import work.buildora.healthsync.ui.components.AnimatedProgressBar
import work.buildora.healthsync.ui.components.NovaCard
import work.buildora.healthsync.ui.components.PillButton
import work.buildora.healthsync.ui.components.RingStat
import work.buildora.healthsync.ui.components.SectionLabel
import work.buildora.healthsync.ui.components.ShimmerBox
import work.buildora.healthsync.ui.dialogs.FoodAppPickerDialog

@Composable
fun HealthScreen(state: NovaAppState) {
    val model = state.model
    var showFoodPicker by remember { mutableStateOf(false) }
    var foodApps by remember { mutableStateOf<List<work.buildora.healthsync.InstalledFoodApp>>(emptyList()) }

    if (showFoodPicker) {
        LaunchedEffect(Unit) {
            foodApps = state.discoverFoodApps()
        }
        FoodAppPickerDialog(
            apps = foodApps,
            emptyNotice = "No supported food logger app detected (e.g. MyFitnessPal, Cronometer, HealthifyMe, MacroFactor). Install an app connected to Google Health Connect to sync nutrition automatically.",
            onDismiss = { showFoodPicker = false },
            onPick = { state.chooseFoodApp(it) },
        )
    }

    LazyColumn(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        contentPadding = PaddingValues(bottom = 16.dp),
    ) {
        if (model == null) {
            item { HealthShimmer() }
            return@LazyColumn
        }
        val cal = model.calorieBudgetState

        // 1. Calories consumed vs budget
        item {
            NovaCard(active = true) {
                SectionLabel("CALORIES CONSUMED VS BUDGET", NovaColors.Amber)
                Row(
                    horizontalArrangement = Arrangement.SpaceEvenly,
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 8.dp),
                ) {
                    RingStat(
                        label = "FOOD KCAL",
                        value = cal.consumedKcal,
                        target = cal.effectiveBudgetKcal,
                        color = if (cal.isOverBudget) NovaColors.Red else NovaColors.Amber,
                        sublabel = if (cal.isOverBudget) {
                            "+${-cal.remainingKcal} over"
                        } else {
                            "${cal.remainingKcal} left"
                        },
                    )
                    RingStat(
                        label = "STEPS",
                        value = model.steps,
                        target = model.stepGoal,
                        color = NovaColors.Teal,
                        sublabel = "of ${model.stepGoal}",
                    )
                }
                Text(
                    text = if (cal.isOverBudget) {
                        "Over budget by ${-cal.remainingKcal} kcal" +
                            if (state.store.includeActiveBurnInBudget) {
                                " · includes ${cal.activeBurnKcal} active burn"
                            } else {
                                ""
                            }
                    } else {
                        "${cal.remainingKcal} kcal left today" +
                            if (state.store.includeActiveBurnInBudget) {
                                " (includes ${cal.activeBurnKcal} active burn)"
                            } else {
                                ""
                            }
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = if (cal.isOverBudget) NovaColors.Red else NovaColors.Emerald,
                    modifier = Modifier.padding(top = 6.dp),
                )
                val vitalsLine = listOfNotNull(
                    "Active ${model.activeCalories} kcal",
                    model.sleepMinutes?.let { "Sleep ${it / 60}h ${it % 60}m" },
                    model.weightKg?.let { String.format(Locale.US, "Weight %.1f kg", it) },
                    model.hydrationMl?.let { "Water ${it} ml" },
                ).joinToString(" · ")
                Text(
                    text = vitalsLine,
                    style = MaterialTheme.typography.bodySmall,
                    color = NovaColors.TextSecondary,
                    modifier = Modifier.padding(top = 8.dp),
                )
                val macros = buildList {
                    model.proteinGrams?.let { add("P ${it.toInt()}g") }
                    model.carbsGrams?.let { add("C ${it.toInt()}g") }
                    model.fatGrams?.let { add("F ${it.toInt()}g") }
                }
                if (macros.isNotEmpty()) {
                    Text(
                        text = "Health Connect macros: ${macros.joinToString(" · ")}",
                        style = MaterialTheme.typography.bodySmall,
                        color = NovaColors.Blue,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
                if (!model.nutritionGranted) {
                    Text(
                        text = "Grant Nutrition read permission in Setup to read food calories directly from Health Connect.",
                        style = MaterialTheme.typography.bodySmall,
                        color = NovaColors.Amber,
                        modifier = Modifier.padding(top = 6.dp),
                    )
                }
            }
        }

        // 2. Meal checkpoints
        item {
            NovaCard {
                SectionLabel("MEAL CHECKPOINTS (READ-ONLY FROM HEALTH CONNECT)")
                cal.meals.forEach { meal ->
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 8.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(NovaColors.ShellElevated)
                            .padding(horizontal = 10.dp, vertical = 8.dp)
                            .animateContentSize(),
                    ) {
                        Text(
                            text = "${meal.timeLabel} · ${meal.label}",
                            style = MaterialTheme.typography.titleMedium,
                            color = NovaColors.TextPrimary,
                        )
                        val badge = when (meal.status) {
                            MealCheckStatus.LOGGED -> "Logged (${meal.loggedKcal} kcal)"
                            MealCheckStatus.DUE_NOW -> "DUE NOW — not logged in Health Connect"
                            MealCheckStatus.DISMISSED -> "Skipped today"
                            MealCheckStatus.UPCOMING -> "Scheduled at ${meal.timeLabel}"
                        }
                        val badgeColor = when (meal.status) {
                            MealCheckStatus.LOGGED -> NovaColors.Emerald
                            MealCheckStatus.DUE_NOW -> NovaColors.Amber
                            else -> NovaColors.TextSecondary
                        }
                        Text(
                            text = badge,
                            style = MaterialTheme.typography.bodySmall,
                            color = badgeColor,
                            modifier = Modifier.padding(top = 2.dp),
                        )
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.padding(top = 6.dp),
                        ) {
                            PillButton(label = "Open Food App", color = NovaColors.Amber) {
                                state.openFoodLogger()
                            }
                            if (meal.status != MealCheckStatus.LOGGED &&
                                meal.status != MealCheckStatus.DISMISSED
                            ) {
                                PillButton(
                                    label = "Skip",
                                    color = NovaColors.TextSecondary,
                                    modifier = Modifier.padding(start = 6.dp),
                                ) { state.dismissMeal(meal.slot) }
                            }
                        }
                    }
                }
            }
        }

        // 3. Budget & reminder settings
        item {
            var budget by remember(model.date) { mutableStateOf(state.store.calorieBudget.toString()) }
            var steps by remember(model.date) { mutableStateOf(state.store.stepGoal.toString()) }
            var lunch by remember(model.date) { mutableStateOf(state.store.lunchTime) }
            var snack by remember(model.date) { mutableStateOf(state.store.snackTime) }
            var dinner by remember(model.date) { mutableStateOf(state.store.dinnerTime) }
            var includeBurn by remember(model.date) { mutableStateOf(state.store.includeActiveBurnInBudget) }

            NovaCard {
                SectionLabel("BUDGET & REMINDER SETTINGS")
                Text(
                    "Daily Calorie Budget (kcal)",
                    style = MaterialTheme.typography.bodySmall,
                    color = NovaColors.TextSecondary,
                    modifier = Modifier.padding(top = 8.dp),
                )
                OutlinedTextField(
                    value = budget,
                    onValueChange = { budget = it.filter { c -> c.isDigit() } },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Text(
                    "Daily Step Goal",
                    style = MaterialTheme.typography.bodySmall,
                    color = NovaColors.TextSecondary,
                    modifier = Modifier.padding(top = 8.dp),
                )
                OutlinedTextField(
                    value = steps,
                    onValueChange = { steps = it.filter { c -> c.isDigit() } },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 8.dp),
                ) {
                    Text(
                        "Add Active Burn calories to daily budget",
                        style = MaterialTheme.typography.bodyMedium,
                        color = NovaColors.TextPrimary,
                        modifier = Modifier.weight(1f),
                    )
                    Switch(
                        checked = includeBurn,
                        onCheckedChange = { includeBurn = it },
                        colors = SwitchDefaults.colors(
                            checkedTrackColor = NovaColors.Teal,
                        ),
                    )
                }
                Text(
                    "Meal Reminder Times (HH:mm)",
                    style = MaterialTheme.typography.bodySmall,
                    color = NovaColors.TextSecondary,
                    modifier = Modifier.padding(top = 6.dp),
                )
                OutlinedTextField(
                    value = lunch,
                    onValueChange = { lunch = it },
                    label = { Text("Lunch time (HH:mm)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = snack,
                    onValueChange = { snack = it },
                    label = { Text("Snacks time (HH:mm)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = dinner,
                    onValueChange = { dinner = it },
                    label = { Text("Dinner time (HH:mm)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(modifier = Modifier.padding(top = 10.dp)) {
                    PillButton(label = "Save Health Settings", color = NovaColors.Teal, strong = true) {
                        state.saveHealthSettings(
                            budget = budget.toIntOrNull(),
                            steps = steps.toIntOrNull(),
                            includeBurn = includeBurn,
                            lunch = lunch,
                            snack = snack,
                            dinner = dinner,
                        )
                    }
                    PillButton(
                        label = "Pick Food App",
                        color = NovaColors.Amber,
                        modifier = Modifier.padding(start = 8.dp),
                    ) { showFoodPicker = true }
                }
            }
        }
    }
}

@Composable
private fun HealthShimmer() {
    Column(
        modifier = Modifier
            .clip(RoundedCornerShape(16.dp))
            .background(NovaColors.Card)
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        ShimmerBox(
            Modifier
                .fillMaxWidth(0.45f)
                .height(14.dp),
        )
        ShimmerBox(
            Modifier
                .fillMaxWidth(0.7f)
                .height(30.dp),
        )
        ShimmerBox(
            Modifier
                .fillMaxWidth(1f)
                .height(8.dp),
        )
    }
}
