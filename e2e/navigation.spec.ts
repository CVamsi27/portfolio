import { expect, test } from "@playwright/test";
import { seed } from "./helpers";

test.describe("navigation & shell", () => {
  test("portfolio root renders as a personal work index", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("body")).toContainText(/Vamsi|Full Stack/i);
    await expect(
      page.getByRole("heading", { name: /Selected work/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Study", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByTestId("nova-simple-mark")).toHaveCount(0);
  });

  test("personal-host root redirects anonymous visitors to login", async ({
    page,
  }) => {
    const resp = await page.request.get("http://127.0.0.1:4111/", {
      headers: { Host: "personal.buildora.work" },
      maxRedirects: 0,
    });
    expect(resp.status()).toBe(307);
    const location = new URL(resp.headers()["location"], resp.url());
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("next")).toBe("/");
  });

  test("portfolio host never serves tracker pages", async ({ page }) => {
    const resp = await page.request.get("http://127.0.0.1:4111/trackers", {
      headers: { Host: "buildora.work" },
      maxRedirects: 0,
    });
    expect([307, 308, 302]).toContain(resp.status());
  });

  test("tracker top bar shows a Today breadcrumb and the dock is hidden on desktop", async ({
    page,
  }) => {
    await seed(page);
    await page.goto("/todo");
    // Breadcrumb back to hub.
    await expect(page.locator('a[href="/hub"]').first()).toBeVisible();
    // Mobile dock is hidden at desktop widths.
    await expect(page.getByTestId("mobile-command-dock")).toBeHidden();
  });

  test("authenticated Personal pages share the mobile command dock", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page);
    for (const route of [
      "/settings",
      "/archive",
      "/share",
      "/shared-with-me",
      "/motivation",
      "/more",
    ]) {
      await page.goto(route);
      await expect(page.getByTestId("mobile-command-dock")).toBeVisible();
    }
  });

  test("personal navigation does not expose the public Study route", async ({
    page,
  }) => {
    await seed(page);
    await page.goto("/trackers");
    await expect(page.locator('a[href="/study"]')).toHaveCount(0);
  });

  test("non-owner sessions hide owner-only Study Bible and curriculum controls", async ({
    page,
  }) => {
    await seed(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/hub");
    await page.getByRole("button", { name: "Tools menu", exact: true }).click();
    await expect(page.getByTestId("personal-study-link")).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(
      page.getByTestId("mobile-command-dock").getByRole("link"),
    ).toHaveCount(5);
    await page.goto("/roadmap?view=curriculum");
    await expect(
      page.getByRole("button", { name: "Curriculum actions", exact: true }),
    ).toHaveCount(0);
  });

  test("personal navbar does not expose account email text", async ({
    page,
  }) => {
    await seed(page);
    await page.goto("/todo");

    const rail = page.getByTestId("command-rail");
    await expect(rail.locator('[data-testid="auth-email"]')).toHaveCount(0);
    await expect(rail).not.toContainText(/@/);
  });

  test("personal navbar uses the simplified NOVA mark", async ({ page }) => {
    await seed(page);
    await page.goto("/todo");

    await expect(page.getByTestId("nova-simple-mark")).toBeVisible();
    await expect(page.getByRole("link", { name: "NOVA home" })).toContainText(
      "NOVA",
    );
  });

  test("personal navbar keeps the five daily destinations and two actions visible", async ({
    page,
  }) => {
    await seed(page);
    await page.goto("/todo");

    const rail = page.getByTestId("command-rail");
    await expect(rail.getByTestId("tracker-primary-nav")).toBeVisible();
    await expect(
      rail.getByTestId("tracker-primary-nav").getByRole("link"),
    ).toHaveCount(5);
    await expect(
      rail
        .getByTestId("tracker-primary-nav")
        .getByRole("link", { name: "Today" }),
    ).toBeVisible();
    await expect(
      rail
        .getByTestId("tracker-primary-nav")
        .getByRole("link", { name: "Plan" }),
    ).toBeVisible();
    await expect(
      rail
        .getByTestId("tracker-primary-nav")
        .getByRole("link", { name: "Progress" }),
    ).toBeVisible();
    await expect(
      rail
        .getByTestId("tracker-primary-nav")
        .getByRole("link", { name: "Health" }),
    ).toHaveAttribute("href", "/health");
    await expect(
      rail
        .getByTestId("tracker-primary-nav")
        .getByRole("link", { name: "Career", exact: true }),
    ).toHaveAttribute("href", "/roadmap");
    await expect(
      rail.getByRole("button", { name: "Tools menu", exact: true }),
    ).toBeHidden();
    await expect(
      rail.getByRole("button", { name: "Quick capture" }),
    ).toHaveCount(0);
  });

  test("mobile personal navigation keeps five destinations with capture in Tools", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page);
    await page.goto("/todo");

    await expect(page.getByTestId("tracker-primary-nav")).toBeHidden();
    await expect(page.getByTestId("mobile-command-dock")).toBeVisible();
    await expect(
      page.getByTestId("mobile-command-dock").getByRole("link"),
    ).toHaveCount(5);
    await expect(
      page
        .getByTestId("mobile-command-dock")
        .getByRole("link", { name: "Health" }),
    ).toHaveAttribute("href", "/health");
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(390);
  });

  test("More keeps Sharing accessible as a secondary destination", async ({
    page,
  }) => {
    await seed(page);
    await page.goto("/more");

    await expect(
      page.getByTestId("more-links").locator('a[href="/share"]'),
    ).toHaveCount(1);
    await expect(
      page.getByTestId("more-links").locator('a[href="/shared-with-me"]'),
    ).toHaveCount(0);
  });

  test("settings keeps account controls outside the navbar", async ({
    page,
  }) => {
    await seed(page);
    await page.goto("/settings");
    const trackerSurface = page.locator('[data-surface="archive"]');
    await expect(trackerSurface.getByText("Account & sync")).toBeVisible();
    await expect(
      trackerSurface
        .getByText("Records are stored on this device.", { exact: true })
        .or(trackerSurface.getByRole("button", { name: /Sign in|Sign out/ })),
    ).toBeVisible();
  });

  test("every primary chapter exposes the shared visual shell", async ({
    page,
  }) => {
    await seed(page);
    for (const route of [
      "/intermittent-fasting",
      "/workout-tracking",
      "/goal",
      "/todo",
      "/settings",
    ]) {
      await page.goto(route);
      await expect(page.getByTestId("chapter-header")).toBeVisible();
    }
  });

  test("PWA assets are served and exempt from the portfolio redirect", async ({
    page,
  }) => {
    const manifest = await page.request.get(
      "http://127.0.0.1:4111/manifest.webmanifest",
      {
        headers: { Host: "buildora.work" },
      },
    );
    expect(manifest.status()).toBe(200);
    const json = await manifest.json();
    expect(json.name).toBe("Vamsi Krishna — Portfolio");
    const sw = await page.request.get("http://127.0.0.1:4111/sw.js", {
      headers: { Host: "buildora.work" },
    });
    expect(sw.status()).toBe(200);
  });

  test("mobile dock stays readable when web fonts are unavailable", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await page.route("**/*.woff2", (route) => route.abort());
    await seed(page);
    await page.addInitScript(() => localStorage.setItem("theme", "light"));
    await page.goto("/hub");
    await page.evaluate(() => document.fonts.ready);
    // CI's generated "Inter Fallback" is wider than macOS's. Force that face so
    // the label-fit assertion is deterministic across platforms.
    await page.addStyleTag({
      content:
        '[data-dock-label] { font-family: "Inter Fallback", Arial, sans-serif !important; }',
    });
    const dock = page.getByTestId("mobile-command-dock");
    await expect(dock.locator("[data-dock-label]")).toHaveCount(5);
    for (const label of await dock.locator("[data-dock-label]").all()) {
      const measurement = await label.evaluate((el) => ({
        text: el.textContent,
        clientWidth: el.clientWidth,
        scrollWidth: el.scrollWidth,
        fontFamily: getComputedStyle(el).fontFamily,
        fontSize: parseFloat(getComputedStyle(el).fontSize),
      }));
      expect(measurement.fontSize).toBeGreaterThanOrEqual(12);
      expect(
        measurement.scrollWidth,
        JSON.stringify(measurement),
      ).toBeLessThanOrEqual(measurement.clientWidth);
    }
    for (const link of await dock.getByRole("link").all()) {
      const box = await link.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
  });
});
