import { test, expect } from "@playwright/test";
import { seed } from "./helpers";

const focusEntry = (id: string, date: string, durationMinutes: number) => {
  const endedAt = Date.parse(`${date}T09:00:00Z`);
  return {
    id,
    label: `Session ${id}`,
    mode: "timed",
    plannedMinutes: durationMinutes,
    startedAt: endedAt - durationMinutes * 60_000,
    endedAt,
    durationMinutes,
    status: "completed",
    createdAt: endedAt,
  };
};

async function records(page: import("@playwright/test").Page) {
  const now = new Date("2026-10-04T09:00:00Z");
  await page.clock.install({ time: now });

  await seed(page, {
    "vk:focus:sessions": [
      focusEntry("s1", "2026-09-15", 30),
      focusEntry("s2", "2026-10-01", 45),
      focusEntry("s3", "2026-10-04", 60),
    ],
    "vk:todos": [
      {
        id: "t1",
        text: "Earlier shipped task",
        done: true,
        date: "2026-10-01",
        priority: "P1",
        tag: "Work",
        createdAt: Date.parse("2026-10-01T08:00:00Z"),
        completedAt: Date.parse("2026-10-01T09:00:00Z"),
      },
      {
        id: "t2",
        text: "Latest shipped task",
        done: true,
        date: "2026-10-04",
        priority: "P1",
        tag: "Work",
        createdAt: Date.parse("2026-10-04T08:00:00Z"),
        completedAt: Date.parse("2026-10-04T09:00:00Z"),
      },
    ],
    "vk:goal": {
      metricByDay: {
        "2026-10-01": 3,
        "2026-10-04": 5,
      },
      milestonesByCategory: {},
    },
  });
}

test("dashboard charts saved dated records across selectable ranges", async ({
  page,
}) => {
  await records(page);
  await page.goto("/dashboard?view=work&metric=focus");
  const lead = page.getByTestId("progress-chart");
  await expect(page.getByTestId("progress-dashboard")).toBeVisible();
  await expect(lead).toHaveCount(1);
  await expect(lead).toContainText("3/30 dated readings");
  await lead.getByText("View dated readings", { exact: true }).click();
  for (const [date, value] of [
    ["2026-09-15", "30"],
    ["2026-10-01", "45"],
    ["2026-10-04", "60"],
  ])
    await expect(
      lead.getByRole("row", { name: new RegExp(date) }),
    ).toContainText(value);
  await expect(lead.getByRole("table")).toContainText("Not recorded");
  await page
    .getByRole("combobox", { name: "Metric", exact: true })
    .selectOption("goal");
  await expect(lead).toContainText("2/30 dated readings");
  await expect(lead.getByRole("row", { name: /2026-10-01/ })).toContainText(
    "3",
  );
  await expect(lead.getByRole("row", { name: /2026-10-04/ })).toContainText(
    "5",
  );
  await expect(lead.getByRole("row", { name: /2026-10-03/ })).toContainText(
    "Not recorded",
  );
  await page
    .getByRole("combobox", { name: "Range", exact: true })
    .selectOption("7");
  await expect(lead).toContainText("2/7 dated readings");
  await page
    .getByRole("combobox", { name: "Metric", exact: true })
    .selectOption("focus");
  await expect(lead.getByRole("row", { name: /2026-09-15/ })).toHaveCount(0);
  await expect(lead.getByRole("row", { name: /2026-10-04/ })).toContainText(
    "60",
  );
  await page
    .getByRole("combobox", { name: "Metric", exact: true })
    .selectOption("tasks");
  await expect(lead).toContainText("2 tasks in this range");
  await expect(lead.getByRole("row", { name: /2026-10-04/ })).toContainText(
    "1",
  );
});

test("through-date selection changes the period and returning to today restores it", async ({
  page,
}) => {
  await records(page);
  await page.goto("/dashboard?view=work&metric=focus");
  await expect(page.getByTestId("progress-chart")).toContainText(
    "3/30 dated readings",
  );
  await page.getByLabel("Through date").fill("2026-09-04");
  await expect(page.getByLabel("Through date")).toHaveValue("2026-09-04");
  await expect(page).toHaveURL(/[?&]date=2026-09-04(?:&|$)/);
  await expect(page.getByTestId("progress-chart")).toContainText(
    "Chart your focus minutes",
  );
  await page
    .getByRole("button", { name: "Back to today", exact: true })
    .click();
  await expect(page.getByLabel("Through date")).toHaveValue("2026-10-04");
  await expect(page.getByTestId("progress-chart")).toContainText(
    "3/30 dated readings",
  );
});

test("empty progress offers recording without fabricated trends and retains navigation", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-10-04T09:00:00Z") });
  await seed(page);
  await page.goto("/dashboard?view=work&metric=focus");
  await expect(
    page.getByRole("heading", { level: 1, name: "Progress", exact: true }),
  ).toBeVisible();
  const lead = page.getByTestId("progress-chart");
  await expect(lead).toContainText("Chart your focus minutes");
  await expect(lead.locator("svg[role=img]")).toHaveCount(0);
  await lead.getByRole("link", { name: "Start focus", exact: true }).click();
  await expect(page).toHaveURL(/\/plan\?view=focus&date=2026-10-04$/);
  await expect(
    page.getByRole("region", { name: "Seven-day progress" }),
  ).toHaveCount(0);
  await page
    .getByTestId("tracker-primary-nav")
    .getByRole("link", { name: "Health", exact: true })
    .click();
  await expect(page).toHaveURL(/\/health$/);
});

for (const width of [320, 390, 768, 1440]) {
  test(`populated dashboard has one readable chart without overflow at ${width}px`, async ({
    page,
  }) => {
    await records(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/dashboard?view=work&metric=focus");
    await expect(
      page.getByRole("img", { name: /Completed focus, min:/ }),
    ).toBeVisible();
    await expect(page.getByTestId("progress-chart")).toHaveCount(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page
      .getByRole("combobox", { name: "Metric", exact: true })
      .selectOption("goal");
    await page.getByText("View dated readings", { exact: true }).click();
    await expect(page.getByRole("table")).toContainText("5");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  });
}

test("Plan links to Tasks so a chosen task starts focus without changing completion", async ({
  page,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  await seed(page, {
    "vk:todos": [
      {
        id: "one",
        text: "First task",
        done: false,
        date: today,
        priority: "P1",
        tag: "Work",
        createdAt: 1,
      },
      {
        id: "two",
        text: "Second task",
        done: false,
        date: today,
        priority: "P2",
        tag: "Work",
        createdAt: 2,
      },
    ],
  });
  await page.goto("/plan");
  await page.getByRole("link", { name: "Tasks", exact: true }).click();
  await page
    .getByRole("button", { name: "Actions for Second task", exact: true })
    .click();
  await page
    .getByRole("menuitem", { name: 'Focus on "Second task"', exact: true })
    .click();
  await expect(page.getByTestId("focus-sprint")).toContainText("Second task");
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("vk:todos")!)[1].done,
    ),
  ).toBe(false);
});
