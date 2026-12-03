import { expect, test } from "@playwright/test";
import { seed } from "./helpers";
import catalogue from "../src/data/career-curriculum.json";

test.describe("personal roadmap", () => {
  test("keeps the hub canonical while tasks return to planning", async ({
    page,
  }) => {
    await seed(page);

    await page.goto("/hub");
    await expect(
      page.getByTestId("today-header").getByRole("heading"),
    ).toBeVisible();
    await expect(page.locator(".dossier-back-link")).toHaveCount(0);

    await page.goto("/todo");
    await expect(
      page
        .getByTestId("tracker-primary-nav")
        .getByRole("link", { name: "Plan" }),
    ).toHaveAttribute("href", "/plan");

    await page.goto("/trackers");
    await expect(
      page.getByTestId("today-header").getByRole("heading"),
    ).toBeVisible();

    const manifest = await page.request.get("/manifest.webmanifest");
    expect(await manifest.json()).toMatchObject({ start_url: "/hub" });
  });

  test("keeps the mobile hub focused without clocks or a progress rail", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page);
    await page.goto("/hub");

    await expect(page.getByTestId("world-clock-strip")).toHaveCount(0);
    await expect(page.getByTestId("progress-rail")).toHaveCount(0);
    await expect(
      page.getByTestId("today-header").locator(".nova-primary-action"),
    ).toBeVisible();
    await expect(page.getByTestId("up-next-lane")).toHaveCount(0);
    await expect(
      page.getByTestId("today-header").locator(".nova-primary-action"),
    ).not.toContainText(/meal window|concrete job offer|about 10 min/i);
    await expect(
      page.getByText("Time zones & reminders", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByTestId("mobile-command-dock").getByRole("link"),
    ).toHaveCount(5);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(390);
  });

  test("captures and retrieves a private archive item", async ({ page }) => {
    await seed(page);
    await page.goto("/archive");

    await page.getByRole("button", { name: "New item", exact: true }).click();
    await page
      .getByLabel("Capture", { exact: true })
      .fill("A useful visa checklist from Berlin");
    await page.getByLabel("Tags").fill("relocation, visa");
    await page.getByRole("button", { name: /save to library/i }).click();
    await expect(
      page.getByText("A useful visa checklist from Berlin"),
    ).toBeVisible();

    await page.getByLabel("Search library").fill("Berlin");
    await expect(
      page.getByText("A useful visa checklist from Berlin"),
    ).toBeVisible();
  });

  test("links archive items to the active goal and previews image references", async ({
    page,
  }) => {
    await seed(page, {
      "vk:prefs": {
        name: "Test User",
        goalCategory: "relocation",
        goalTitle: "Relocate to Germany",
        weightUnit: "kg",
        questionnaireDone: true,
      },
    });
    await page.goto("/archive");

    await page.getByRole("button", { name: "New item", exact: true }).click();
    await page.getByRole("button", { name: /image/i }).click();
    await page
      .getByLabel("Capture", { exact: true })
      .fill("Berlin relocation moodboard");
    await page
      .getByLabel("Source URL")
      .fill("https://images.unsplash.com/photo-1467269204594-9661b134dd2b");
    await page.getByRole("button", { name: /save to library/i }).click();
    await expect(
      page.getByRole("img", { name: /berlin relocation moodboard/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("listitem").getByText("Relocation", { exact: true }),
    ).toBeVisible();

    await page
      .getByRole("group", { name: "Library scope" })
      .getByRole("button", { name: "Relocation", exact: true })
      .click();
    await expect(page.getByText("Berlin relocation moodboard")).toBeVisible();
  });

  test("keeps a broken archive image reference understandable", async ({
    page,
  }) => {
    await seed(page, {
      "vk:prefs": {
        name: "Test User",
        goalCategory: "relocation",
        goalTitle: "Relocate to Germany",
        weightUnit: "kg",
        questionnaireDone: true,
      },
      "vk:archive:items": [
        {
          id: "broken-image",
          body: "Old image reference",
          kind: "image",
          tags: [],
          sourceUrl: "https://images.unsplash.com/not-found",
          goalCategory: "relocation",
          pinned: false,
          createdAt: Date.now(),
        },
      ],
    });
    await page.goto("/archive");
    await expect(
      page.getByRole("img", { name: /old image reference image unavailable/i }),
    ).toBeVisible();
  });

  test("offers recovery after an incomplete weekly commitment", async ({
    page,
  }) => {
    await seed(page, {
      "vk:prefs": {
        name: "Test User",
        goalCategory: "relocation",
        goalTitle: "Relocate to Germany",
        weightUnit: "kg",
        questionnaireDone: true,
      },
      "vk:goal": {
        metricByDay: {},
        milestonesByCategory: {},
        weeklyCommitment: {
          text: "Finish visa paperwork",
          weekOf: "2020-01-06",
        },
      },
    });
    await page.goto("/goal");
    await expect(page.getByTestId("weekly-review")).toContainText(
      "Finish visa paperwork",
    );
    await page.getByRole("button", { name: /carry forward/i }).click();
    await expect(page.getByText(/carried forward/i)).toBeVisible();
  });

  test("saves opt-in reminder preferences without requiring push infrastructure", async ({
    page,
  }) => {
    await seed(page);
    await page.goto("/settings#reminders");

    await page.getByLabel("Weigh-in reminder").check();
    await page.getByLabel("Weigh-in time").fill("08:15");
    await page.getByRole("button", { name: /save reminders/i }).click();
    await expect(
      page.getByText("Reminders saved", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() =>
        JSON.parse(localStorage.getItem("vk:reminders") ?? "{}"),
      ),
    ).toMatchObject({ weighIn: { enabled: true, time: "08:15" } });
  });

  test("isolates seeded owner curriculum and timetable from non-owner sessions", async ({
    page,
  }) => {
    await page.clock.install({ time: new Date("2026-09-30T10:00:00+05:30") });
    await seed(page, {
      "vk:timetable_100_days": {
        days: [
          {
            ...catalogue.days[0],
            date: "2026-09-30",
            title: "Execution Context",
          },
        ],
      },
    });
    await page.goto("/roadmap?view=roadmap");
    await expect(page.getByText("Study in this order")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Curriculum", exact: true }),
    ).toHaveCount(0);
  });

  test("does not fire owner-only IST career nudges for non-owner sessions", async ({
    page,
  }) => {
    await seed(page, {
      "vk:reminders": {
        weighIn: { enabled: false, time: "08:00" },
        focus: { enabled: false, time: "09:00" },
        evening: { enabled: false, time: "20:30" },
        career: {
          morning: { enabled: true, time: "07:00" },
          study: { enabled: false, time: "10:25" },
          roleResearch: { enabled: false, time: "12:25" },
          interview: { enabled: false, time: "17:25" },
          eveningReview: { enabled: false, time: "20:30" },
          windDown: { enabled: false, time: "21:30" },
        },
      },
    });
    await page.clock.install({ time: new Date("2026-09-30T01:30:00.000Z") });
    await page.goto("/hub");
    await expect(
      page.getByRole("heading", { name: "Today", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("status").filter({ hasText: "Wake up and refresh" }),
    ).toHaveCount(0);
  });

  test("turns the goal roadmap into a weekly commitment", async ({ page }) => {
    await seed(page);
    await page.goto("/goal");

    await page.getByText("Edit goal and category", { exact: true }).click();
    await page
      .getByLabel("Weekly commitment")
      .fill("Contact three Berlin hiring managers");
    await page.getByRole("button", { name: /save weekly commitment/i }).click();
    await expect(
      page.getByText("Contact three Berlin hiring managers"),
    ).toBeVisible();
  });

  test("keeps the hub within the viewport at supported mobile widths", async ({
    page,
  }) => {
    await seed(page);
    for (const width of [320, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/hub");
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width);
    }
  });
});
