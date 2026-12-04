import { expect, test, type Page } from "@playwright/test";
import { seed } from "./helpers";

/**
 * Telegram is an opt-in legacy channel behind a collapsed disclosure —
 * open it before interacting with the studio (again after every reload).
 */
async function openTelegramStudio(page: Page) {
  await page
    .getByText("Telegram — optional legacy channel", { exact: false })
    .click();
  const studio = page.getByTestId("telegram-studio");
  await expect(studio).toBeVisible();
  return studio;
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/push/config", (route) =>
    route.fulfill({ json: { publicKey: null } }),
  );
  await page.route("**/api/telegram/config", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        json: {
          configured: { sharedBot: true, tableUnavailable: false },
          settings: {
            enabled: false,
            chatId: "",
            hasCustomBotToken: false,
            timezone: "UTC",
            includeRoutine: true,
            includeTimetable: true,
          },
        },
      });
      return;
    }
    const payload = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      json: {
        settings: {
          enabled: Boolean(payload.enabled),
          chatId: String(payload.chatId ?? ""),
          hasCustomBotToken: Boolean(payload.botToken),
          timezone: String(payload.timezone ?? "UTC"),
          includeRoutine: payload.includeRoutine !== false,
          includeTimetable: payload.includeTimetable !== false,
        },
      },
    });
  });
});

test("owner-only delivery status fails closed when server authentication is unavailable", async ({
  request,
}) => {
  const response = await request.get("/api/telegram/status");
  expect([401, 503]).toContain(response.status());
  expect(await response.json()).toEqual({ error: expect.any(String) });
  expect(response.headers()["cache-control"]).toContain("no-store");
});

test("settings exposes native Web Push and self-service Telegram Studio without owner sprint controls", async ({
  page,
}) => {
  await seed(page);
  await page.goto("/settings#notifications");

  await expect(
    page.getByRole("heading", {
      name: "Native OS & Web Push Notifications",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Enable Native Push", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Send Test Notification", exact: true }),
  ).toBeVisible();

  const studio = await openTelegramStudio(page);
  await expect(
    studio.getByRole("heading", { name: "Your Telegram connection", exact: true }),
  ).toBeVisible();
  await expect(
    studio.getByText("Owner career sprint Telegram diagnostics"),
  ).toHaveCount(0);
  await expect(
    page.getByRole("checkbox", { name: "Career Telegram reminders" }),
  ).toHaveCount(0);
});

test("users can create, validate, persist, and delete custom scheduled Telegram & push messages", async ({
  page,
}) => {
  await seed(page);
  await page.goto("/settings#notifications");

  const studio = await openTelegramStudio(page);
  await studio.getByPlaceholder("e.g. Evening Food & Steps Check").fill("Night check-in");
  await studio
    .getByPlaceholder(/Today's goal:/)
    .fill("Steps {{steps}} · Calories {{calories}}");
  await studio
    .getByPlaceholder("Optional URL (/health or https://...)")
    .fill("javascript:alert(1)");
  await studio
    .getByRole("button", { name: "Add scheduled message", exact: true })
    .click();

  await expect(studio.getByRole("alert")).toContainText("valid optional URL");

  await studio
    .getByPlaceholder("Optional URL (/health or https://...)")
    .fill("/health");
  await studio
    .getByRole("button", { name: "Add scheduled message", exact: true })
    .click();

  await expect(studio.getByText(/Night check-in/)).toBeVisible();

  await page.reload();
  const reloadedStudio = await openTelegramStudio(page);
  await expect(reloadedStudio.getByText(/Night check-in/)).toBeVisible();

  await reloadedStudio
    .getByRole("button", { name: "Delete Night check-in", exact: true })
    .click();
  await expect(reloadedStudio.getByText(/Night check-in/)).toHaveCount(0);
});

test("saving self-service Telegram settings posts sanitized config", async ({
  page,
}) => {
  await seed(page);
  let savedBody: Record<string, unknown> | null = null;
  await page.route("**/api/telegram/config", async (route) => {
    if (route.request().method() === "PUT") {
      savedBody = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        json: {
          settings: {
            enabled: true,
            chatId: "987654321",
            hasCustomBotToken: false,
            timezone: "Europe/Berlin",
            includeRoutine: true,
            includeTimetable: true,
          },
        },
      });
      return;
    }
    await route.fulfill({
      json: {
        configured: { sharedBot: true, tableUnavailable: false },
        settings: {
          enabled: false,
          chatId: "",
          hasCustomBotToken: false,
          timezone: "UTC",
          includeRoutine: true,
          includeTimetable: false,
        },
      },
    });
  });

  await page.goto("/settings#notifications");
  const studio = await openTelegramStudio(page);
  await studio.getByPlaceholder("e.g. 123456789").fill("987654321");
  await studio.getByPlaceholder("America/New_York").fill("Europe/Berlin");
  await studio
    .getByRole("checkbox", { name: "Enable automated Telegram delivery" })
    .check();
  await studio.getByRole("button", { name: "Save & Verify", exact: true }).click();

  await expect(
    studio.getByText("Telegram verified & saved."),
  ).toBeVisible();
  expect(savedBody).toEqual({
    enabled: true,
    chatId: "987654321",
    clearBotToken: false,
    timezone: "Europe/Berlin",
    includeRoutine: true,
    includeTimetable: false,
  });
});
