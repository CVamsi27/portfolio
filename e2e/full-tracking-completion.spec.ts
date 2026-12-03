import { test, expect } from "@playwright/test";
import { seed, todayKey } from "./helpers";
const futureKey = (daysAhead: number) => {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().slice(0, 10);
};
const task = {
  id: "planned",
  text: "Build the shipping feature",
  done: false,
  date: todayKey(),
  priority: "P1",
  tag: "Work",
  createdAt: 1,
};
test("task deletion and completed cleanup offer undo, and dates are editable", async ({
  page,
}) => {
  await seed(page, { "vk:todos": [task] });
  await page.goto("/todo");
  await page.getByText(task.text, { exact: true }).click();
  await page
    .getByLabel("Due date for Build the shipping feature")
    .fill(futureKey(10));
  await page.getByText("Filters", { exact: true }).click();
  await page.getByLabel("Task dates").selectOption("upcoming");
  await expect(page.getByText(task.text, { exact: true })).toBeVisible();
  await page.locator(".workspace-action-menu").first().click();
  await page
    .getByRole("menuitem", { name: "Delete task", exact: true })
    .click();
  await expect(page.getByText(task.text, { exact: true })).toBeHidden();
  await page.getByRole("button", { name: "Undo task deletion" }).click();
  await expect(page.getByText(task.text, { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: `Mark "${task.text}" done`, exact: true })
    .click();
  await page.getByRole("button", { name: "Completed", exact: true }).click();
  await page
    .getByRole("button", { name: "Clear completed", exact: true })
    .click();
  await page.getByRole("button", { name: "Undo task deletion" }).click();
  await expect(page.getByText(task.text, { exact: true })).toBeVisible();
});
test("Today and task focus open the intended task in the shared Plan workspace", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-10-05T03:00:00Z"));
  await seed(page, { "vk:todos": [{ ...task, date: "2026-10-05" }] });
  await page.goto("/hub");
  await page
    .getByRole("link", { name: "Start focused work", exact: true })
    .click();
  await expect(page.getByTestId("focus-sprint")).toContainText(task.text);
});
test("study sessions stay visible across routes and use the same active record", async ({
  page,
}) => {
  await seed(page, {
    "vk:study:active_session": {
      id: "study",
      chapterId: "one",
      chapterTitle: "Database design",
      chapterUrl: "https://study.buildora.work",
      stack: "Backend",
      day: 1,
      date: todayKey(),
      startedAt: Date.now(),
      pausedMs: 0,
      targetMinutes: 25,
      distractionCount: 0,
      attentionChecksTotal: 0,
      attentionChecksPassed: 0,
      strictLockdown: false,
      notes: "",
    },
  });
  await page.goto("/health");
  await expect(page.getByTestId("study-session-status")).toContainText(
    "Database design",
  );
  await page.goto("/plan?view=focus");
  await page
    .getByRole("button", { name: "Start focus sprint", exact: true })
    .click();
  await expect(
    page.getByText(
      "A study session is already active. Resume or finish it from Roadmap first.",
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Pause study session" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Resume study session" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel study session" }).click();
  await expect(page.getByTestId("study-session-status")).toBeHidden();
  const record = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("vk:work:active")!),
  );
  expect(record).toMatchObject({ version: 1, current: null });
});
test("Review includes saved focus, tasks, goals and read-only health charts without manual logging", async ({
  page,
}) => {
  const today = todayKey();
  const timestamp = Date.parse(`${today}T09:00:00Z`);
  await seed(page, {
    "vk:focus:sessions": [
      {
        id: "focus-1",
        label: "Deep architecture work",
        mode: "timed",
        plannedMinutes: 25,
        startedAt: timestamp - 25 * 60_000,
        endedAt: timestamp,
        durationMinutes: 25,
        status: "completed",
        createdAt: timestamp,
      },
    ],
    "vk:todos": [
      {
        ...task,
        done: true,
        completedAt: timestamp,
      },
    ],
    "vk:goal": {
      metricByDay: { [today]: 4 },
      milestonesByCategory: {},
    },
  });
  await page.goto("/review");
  await expect(
    page.getByRole("heading", { name: "Weekly review", exact: true }),
  ).toBeVisible();
  await page.goto("/dashboard?view=reflection");
  await page
    .getByRole("link", { name: "Write or edit reflection", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Daily reflection" }),
  ).toBeVisible();
  await page.goto("/dashboard?view=work&metric=focus");
  await page.getByText("View dated readings", { exact: true }).click();
  await expect(
    page
      .getByTestId("progress-chart")
      .getByRole("row", { name: new RegExp(today) }),
  ).toContainText("25");
  await page
    .getByRole("combobox", { name: "Metric", exact: true })
    .selectOption("tasks");
  await expect(
    page
      .getByTestId("progress-chart")
      .getByRole("row", { name: new RegExp(today) }),
  ).toContainText("1");
  await page
    .getByRole("combobox", { name: "Metric", exact: true })
    .selectOption("goal");
  await expect(
    page
      .getByTestId("progress-chart")
      .getByRole("row", { name: new RegExp(today) }),
  ).toContainText("4");
  await page.goto("/dashboard?view=health");
  await expect(
    page.getByText("Calories consumed vs budget", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Exercise minutes", { exact: true }),
  ).toBeVisible();
});

test("invalid active-session backups fail before changing any records", async ({
  page,
}) => {
  await seed(page, { "vk:todos": [task] });
  await page.goto("/settings#data");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Import backup/ }).click();
  await (
    await chooser
  ).setFiles({
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        app: "vk-tracker-suite",
        version: 2,
        data: {
          todos: [],
          "work:active": {
            version: 1,
            current: {
              kind: "study",
              session: { id: "bad", startedAt: "tomorrow" },
            },
          },
        },
      }),
    ),
  });
  await expect(page.getByText("Import failed", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("vk:todos")!)),
  ).toEqual([task]);
});

test("task capture uses the device calendar date at an IST day boundary", async ({
  browser,
}) => {
  const context = await browser.newContext({ timezoneId: "Asia/Kolkata" });
  const page = await context.newPage();
  await page.clock.install({ time: new Date("2026-10-03T20:00:00Z") });
  await seed(page);
  await page.goto("/todo");
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  await page
    .getByRole("textbox", { name: "New task", exact: true })
    .fill("Local calendar task");
  await page
    .getByRole("textbox", { name: "New task", exact: true })
    .press("Enter");
  const todos = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("vk:todos")!),
  );
  expect(todos[0].date).toBe("2026-10-04");
  await context.close();
});

test("Library keeps the old archive URL and goal planning links directly to Motivation", async ({
  page,
}) => {
  await seed(page);
  await page.goto("/archive");
  await expect(
    page.getByRole("heading", { name: "Library", exact: true }),
  ).toBeVisible();
  await page.goto("/goal");
  await page
    .locator(".personal-content")
    .getByRole("link", { name: "Motivation", exact: true })
    .click();
  await expect(page).toHaveURL(/\/motivation$/);
});

test("phone task date editing does not overlap action controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await seed(page, { "vk:todos": [task] });
  await page.goto("/todo");
  await page.getByText(task.text, { exact: true }).click();
  const date = await page.getByLabel(`Due date for ${task.text}`).boundingBox();
  const priority = await page
    .locator(".workspace-action-menu")
    .first()
    .boundingBox();
  expect(
    date &&
      priority &&
      (date.y >= priority.y + priority.height ||
        date.x + date.width <= priority.x ||
        priority.x + priority.width <= date.x),
  ).toBe(true);
});
