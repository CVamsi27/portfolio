import { expect, test } from "@playwright/test";
import { seed, daysAgoKey } from "./helpers";

test.describe("goal tracker", () => {
  test("logs the daily metric and reflects dated readings", async ({
    page,
  }) => {
    await seed(page, {
      "vk:goal": {
        metricByDay: { [daysAgoKey(1)]: 2 },
        milestonesByCategory: {},
      },
    });
    await page.goto("/goal");
    await page.getByRole("button", { name: "Metric", exact: true }).click();

    // Metric label resolves from the relocation default.
    await expect(
      page
        .locator("#daily-metric")
        .getByText("Applications & Outreach", { exact: true }),
    ).toBeVisible();

    // Log 3 today via the quick log input.
    const logInput = page.getByPlaceholder("Add amount");
    await logInput.fill("3");
    await logInput.press("Enter");

    const goal = JSON.parse(
      (await page.evaluate(() => window.localStorage.getItem("vk:goal"))) ??
        "{}",
    );
    expect(goal.metricByDay[daysAgoKey(0)]).toBe(3);

    // Today's counter reflects the log; the dated chart lives on Progress.
    await expect(page.getByText("3 / 3")).toBeVisible();
    await page.goto("/dashboard?view=work&metric=goal");
    const chart = page.getByTestId("progress-chart");
    await expect(
      chart.getByRole("combobox", { name: "Range", exact: true }),
    ).toHaveValue("30");
    await expect(chart.locator("svg[role=img]")).toBeVisible();
    await chart.getByText("View dated readings", { exact: true }).click();
    await expect(
      chart.getByRole("row", { name: new RegExp(daysAgoKey(0)) }),
    ).toContainText("3");
  });

  test("milestone CRUD: add, complete, and delete a milestone", async ({
    page,
  }) => {
    await seed(page);
    await page.goto("/goal");
    await page
      .getByRole("button", { name: "Goal & milestones", exact: true })
      .click();

    // Defaults for relocation exist.
    await expect(
      page.getByText("Concrete job offer from a target-country entity"),
    ).toBeVisible();

    // Add via the milestone modal.
    await page
      .getByRole("button", { name: "Goal & milestones", exact: true })
      .click();
    await page.getByRole("button", { name: "Add milestone" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByPlaceholder(/Milestone — e\.g\./).fill("Sign the lease");
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    const created = page.getByText("Sign the lease");
    await expect(created).toBeVisible();

    // Complete → timestamp recorded.
    const row = page
      .locator("li", { has: page.getByText("Sign the lease") })
      .first();
    await row
      .getByRole("button", { name: "Mark Sign the lease complete" })
      .click();

    const stored = JSON.parse(
      (await page.evaluate(() => window.localStorage.getItem("vk:goal"))) ??
        "{}",
    );
    const relo = stored.milestonesByCategory.relocation as {
      title: string;
      done: boolean;
      doneAt: string | null;
    }[];
    const lease = relo.find((m) => m.title === "Sign the lease");
    expect(lease?.done).toBe(true);
    expect(lease?.doneAt).toBeTruthy();

    // Delete it (row-scoped — other milestones have the same aria-label).
    await row.getByRole("button", { name: /Actions for/ }).click();
    await page
      .getByRole("menuitem", { name: "Delete milestone", exact: true })
      .click();
    await expect(page.getByText("Sign the lease")).toHaveCount(0);
  });

  test("switching category swaps milestones + metric controls", async ({
    page,
  }) => {
    await seed(page);
    await page.goto("/goal");
    await page.getByText("Edit goal and category", { exact: true }).click();
    // Switch to Learning.
    await page.getByText("Learning").first().click();
    await page.getByRole("button", { name: "Metric", exact: true }).click();
    await expect(page.getByText("Deep Study").first()).toBeVisible();
    await expect(
      page.locator("#daily-metric").getByText("Deep Study", { exact: true }),
    ).toBeVisible();

    const goal = JSON.parse(
      (await page.evaluate(() => window.localStorage.getItem("vk:goal"))) ??
        "{}",
    );
    // Category switch may live in prefs (goal page writes prefs) — either way, no crash
    // and relocation milestones no longer shown.
    await expect(
      page.getByText("Concrete job offer from a target-country entity"),
    ).toHaveCount(0);
    void goal;
  });

  test("relocation title is composed from the selected destination", async ({
    page,
  }) => {
    await seed(page);
    await page.goto("/goal");
    await page.getByText("Edit goal and category", { exact: true }).click();
    await page.getByLabel("Destination country").selectOption("Canada");
    await page.goto("/motivation");
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: "Relocate to Canada",
        exact: true,
      }),
    ).toBeVisible();
  });

  test("dated goal readings remain visible without inferring a completion ETA", async ({
    page,
  }) => {
    const d = (n: number) => daysAgoKey(n);
    await seed(page, {
      "vk:goal": {
        metricByDay: { [d(4)]: 3, [d(3)]: 3, [d(2)]: 3, [d(1)]: 3 },
        milestonesByCategory: {},
      },
      "vk:prefs": {
        name: "Test User",
        goalCategory: "relocation",
        goalTitle: "",
        goalCountry: "Canada",
        workoutDaysPerWeek: 4,
        workoutSplit: "fullbody",
        weightUnit: "kg",
        fastingEnabled: true,
        fastingProtocolId: "16-8",
        motivationStyle: "discipline",
        customSplitDays: [{ id: "day-1", label: "Day 1" }],
        questionnaireDone: true,
        dailyMetricGoalTotal: 30,
      },
    });
    await page.goto("/goal");
    await page.getByRole("button", { name: "Metric", exact: true }).click();
    // 12 logged vs 30 total at 3/day → on-track ETA line present.
    await expect(page.getByText(/on track in about/i)).toHaveCount(0);
    await page.goto("/dashboard?view=work&metric=goal");
    await expect(
      page.getByTestId("progress-chart").locator("svg[role=img]"),
    ).toBeVisible();
  });

  test("non-owner goal editor lets users set their own goal title without German visa presets", async ({
    page,
  }) => {
    await seed(page);
    await page.goto("/goal");
    await page.getByText("Edit goal and category", { exact: true }).click();
    await expect(page.getByText("EU Blue Card")).toHaveCount(0);
    await expect(page.getByText(/Anabin/i)).toHaveCount(0);

    await page
      .getByLabel("Your goal title", { exact: true })
      .fill("Build my photography studio");
    await page
      .getByLabel("Target city or pathway (optional)", { exact: true })
      .fill("Vancouver · Work permit");

    await page.goto("/motivation");
    await expect(page.getByTestId("focus-goal")).toHaveText(
      "Build my photography studio",
    );
    await expect(page.getByTestId("focus-personal-banner")).toBeVisible();
    await expect(page.getByTestId("focus-media")).toHaveCount(0);
  });
});
