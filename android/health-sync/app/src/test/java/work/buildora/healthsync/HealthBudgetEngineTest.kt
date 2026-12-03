package work.buildora.healthsync

import org.junit.Assert.*
import org.junit.Test

class HealthBudgetEngineTest {
    @Test
    fun healthConnectMealTypesAndTimeFallbackClassifyAccurately() {
        assertEquals(MealSlot.BREAKFAST, classifyMealSlot(1, 14, 0))
        assertEquals(MealSlot.LUNCH, classifyMealSlot(2, 10, 0))
        assertEquals(MealSlot.DINNER, classifyMealSlot(3, 18, 0))
        assertEquals(MealSlot.SNACK, classifyMealSlot(4, 21, 0))

        // Unknown mealType falls back to local clock
        assertEquals(MealSlot.BREAKFAST, classifyMealSlot(0, 9, 30))
        assertEquals(MealSlot.LUNCH, classifyMealSlot(0, 14, 15))
        assertEquals(MealSlot.SNACK, classifyMealSlot(0, 18, 0))
        assertEquals(MealSlot.DINNER, classifyMealSlot(0, 21, 0))
    }

    @Test
    fun budgetAndMealCheckpointsSurfaceDueMealsAndRemainingCalories() {
        val state =
            evaluateCalorieBudget(
                consumedKcal = 1350,
                budgetKcal = 2000,
                activeBurnKcal = 300,
                includeActiveBurn = false,
                mealKcalBySlot = mapOf(MealSlot.BREAKFAST to 450, MealSlot.LUNCH to 900),
                mealItemCounts = mapOf(MealSlot.BREAKFAST to 2, MealSlot.LUNCH to 1),
                dismissedSlots = emptySet(),
                configs = defaultMealConfigs(),
                currentHour = 18,
                currentMinute = 15,
            )

        assertEquals(650, state.remainingKcal)
        assertFalse(state.isOverBudget)
        assertEquals(67, state.progressPercent)
        assertEquals(MealCheckStatus.LOGGED, state.meals[0].status) // Lunch logged
        assertEquals(MealCheckStatus.DUE_NOW, state.meals[1].status) // 18:00 Snacks due at 18:15
        assertEquals(MealCheckStatus.UPCOMING, state.meals[2].status) // 21:00 Dinner upcoming
        assertEquals(MealSlot.SNACK, state.urgentMeal?.slot)
    }

    @Test
    fun includeActiveBurnAndOverBudgetBehaveCorrectly() {
        val state =
            evaluateCalorieBudget(
                consumedKcal = 2400,
                budgetKcal = 2000,
                activeBurnKcal = 250,
                includeActiveBurn = true,
                mealKcalBySlot = emptyMap(),
                mealItemCounts = emptyMap(),
                dismissedSlots = setOf(MealSlot.LUNCH),
                configs = defaultMealConfigs(),
                currentHour = 21,
                currentMinute = 30,
            )

        assertEquals(2250, state.effectiveBudgetKcal)
        assertEquals(-150, state.remainingKcal)
        assertTrue(state.isOverBudget)
        assertEquals(100, state.progressPercent)
        assertEquals(MealCheckStatus.DISMISSED, state.meals[0].status)
        assertEquals(MealSlot.DINNER, state.urgentMeal?.slot)
    }
}
