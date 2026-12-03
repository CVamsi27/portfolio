import { expect, test } from "@playwright/test";
import { seed } from "./helpers";

test.describe("goal motivation", () => {
  test("milestone action opens the user's goal plan without changing goal or focus data", async ({
    page,
  }) => {
    const original = {
      metricByDay: { "2026-10-03": 2 },
      milestonesByCategory: {
        relocation: [
          {
            id: "visa",
            title: "Collect visa documents",
            done: false,
            doneAt: null,
          },
        ],
      },
    };
    await seed(page, { "vk:goal": original });
    await page.goto("/motivation");
    await expect(page.getByTestId("focus-next-action")).toContainText(
      "Collect visa documents",
    );
    await page.getByRole("link", { name: "Review goal", exact: true }).click();
    await expect(page).toHaveURL(/\/goal$/);
    expect(
      await page.evaluate(() => JSON.parse(localStorage.getItem("vk:goal")!)),
    ).toEqual(original);
    expect(
      await page.evaluate(() =>
        JSON.parse(localStorage.getItem("vk:focus:active") ?? "null"),
      ),
    ).toBeNull();
  });

  test("non-owner motivation leads with the user's personal banner without owner Germany imagery", async ({
    page,
  }) => {
    const galleryRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/images/motivation/germany-")) {
        galleryRequests.push(request.url());
      }
    });
    await seed(page);
    await page.goto("/motivation");
    const banner = page.getByTestId("focus-personal-banner");
    await expect(banner).toBeVisible();
    await expect(page.getByTestId("focus-media")).toHaveCount(0);
    await expect(
      page.getByRole("group", { name: "Choose a Germany view" }),
    ).toHaveCount(0);
    expect(galleryRequests).toHaveLength(0);
    const bannerBounds = await banner.boundingBox();
    const goalBounds = await page.getByTestId("focus-goal").boundingBox();
    expect(goalBounds!.y).toBeGreaterThan(
      bannerBounds!.y + bannerBounds!.height - 1,
    );
    await expect(page.getByTestId("focus-goal")).toHaveText(
      "Relocate to Canada",
    );
    await expect(
      banner.getByRole("link", { name: /Edit goal/i }),
    ).toHaveAttribute("href", "/goal");
  });

  test("media service stays unused even if unavailable for non-owner goals", async ({
    page,
  }) => {
    await page.route("**/api/motivation-media**", (route) => route.abort());
    await seed(page);
    await page.goto("/motivation");
    await expect(page.getByTestId("focus-personal-banner")).toBeVisible();
    await expect(page.getByTestId("goal-why")).toContainText("Canada");
    await expect(page.getByTestId("focus-goal")).toHaveText(
      "Relocate to Canada",
    );
    await expect(
      page.getByRole("link", { name: "Review goal", exact: true }),
    ).toBeVisible();
  });

  test("another reminder changes encouragement without taking over the screen", async ({
    page,
  }) => {
    await seed(page);
    await page.goto("/motivation");
    const before = await page.locator("blockquote").textContent();
    await page.getByRole("button", { name: "Another reminder" }).click();
    await expect(page.locator("blockquote")).not.toHaveText(before!);
    await expect(page.getByRole("button", { name: /Focus Mode/ })).toHaveCount(
      0,
    );
    expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
  });

  test("goal page remains readable at phone and tablet widths", async ({
    page,
  }) => {
    await seed(page, {
      "vk:prefs": {
        goalCategory: "career",
        goalTitle:
          "Build a career where I can solve meaningful engineering problems with a team I trust",
        questionnaireDone: true,
      },
    });
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/motivation");
      await expect(page.getByTestId("focus-goal")).toContainText(
        "meaningful engineering",
      );
      await expect(
        page.getByRole("link", { name: "Open Roadmap", exact: true }),
      ).toHaveAttribute("href", "/roadmap?view=opportunities");
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      const banner = page.getByTestId("focus-personal-banner");
      const bounds = await banner.boundingBox();
      const parent = await banner.locator("..").boundingBox();
      expect(bounds!.height).toBeGreaterThanOrEqual(120);
      expect(bounds!.width).toBeLessThanOrEqual(parent!.width);

      const action = await page
        .getByRole("link", { name: "Open Roadmap", exact: true })
        .boundingBox();
      expect(action!.height).toBeGreaterThanOrEqual(44);
    }
  });
});
