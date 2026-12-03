import { test, expect } from "@playwright/test";
import manifest from "../public/downloads/manifest.json";
import { seed } from "./helpers";

test("health pairing reviews permissions and displays server errors without claiming a connection", async ({
  page,
}) => {
  await seed(page);
  await page.route("**/api/health-connect/devices", (route) =>
    route.fulfill({ json: { devices: [] } }),
  );
  await page.route("**/api/health-connect/records**", (route) =>
    route.fulfill({ json: { records: [], hasMore: false } }),
  );
  await page.route("**/api/health-connect/claim", (route) =>
    route.fulfill({
      status: 409,
      json: { error: "Pairing code expired. Create a new code on your phone." },
    }),
  );
  await page.goto("/health?view=connections");
  await expect(
    page.getByRole("heading", { name: "Android Health Connect" }),
  ).toBeVisible();
  await page
    .getByLabel("Pairing code", { exact: true })
    .fill("ABCDEF1234567890");
  await expect(
    page.getByRole("button", { name: "Connect device", exact: true }),
  ).toBeDisabled();
  await page
    .getByLabel(
      /Allow this device to import Google Health Connect metrics read-only/,
    )
    .check();
  await page
    .getByRole("button", { name: "Connect device", exact: true })
    .click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Pairing code expired" }),
  ).toContainText("Pairing code expired");
  await expect(
    page.getByText("No device connected.", { exact: true }),
  ).toBeVisible();
});

test("imported records preserve sources and disconnect requires an explicit device choice", async ({
  page,
}) => {
  await seed(page);
  const devices = [
    {
      id: "device-1",
      label: "My Android phone",
      lastSyncAt: "2026-10-07T06:00:00Z",
    },
  ];
  await page.route("**/api/health-connect/devices", (route) =>
    route.fulfill({ json: { devices } }),
  );
  await page.route("**/api/health-connect/records**", (route) =>
    route.fulfill({
      json: {
        records: [
          {
            id: "w1",
            type: "weight",
            date: "2026-10-07",
            value: 72,
            unit: "kg",
            source: "com.example.scale",
            measuredAt: "2026-10-07T06:00:00Z",
            updatedAt: 1,
          },
        ],
        hasMore: false,
      },
    }),
  );
  await page.route("**/api/health-connect/revoke", async (route) => {
    devices.length = 0;
    await route.fulfill({ json: { revoked: true } });
  });
  await page.goto("/health?view=connections&date=2026-10-07");
  await expect(
    page.getByText("My Android phone", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("72 kg", { exact: true })).toBeVisible();
  await expect(
    page.getByText("com.example.scale", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Disconnect My Android phone", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirm disconnect", exact: true })
    .click();
  await expect(
    page.getByText("No device connected.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("72 kg", { exact: true })).toBeVisible();
});

test("downloadable Android APK and iOS packages render direct links and serve native content types", async ({
  page,
  request,
}) => {
  await seed(page);
  await page.route("**/api/health-connect/devices", (route) =>
    route.fulfill({ json: { devices: [] } }),
  );
  await page.route("**/api/health-connect/records**", (route) =>
    route.fulfill({ json: { records: [], hasMore: false } }),
  );
  await page.goto("/health?view=connections");

  const apkLink = page.getByRole("link", {
    name: /Download Android APK/i,
  });
  await expect(apkLink).toHaveAttribute(
    "href",
    "/downloads/nova-companion-android.apk",
  );
  await expect(apkLink).toHaveAttribute(
    "download",
    "nova-companion-android.apk",
  );

  const profileLink = page.getByRole("link", {
    name: /Install iPhone App Profile/i,
  });
  await expect(profileLink).toHaveAttribute(
    "href",
    "/downloads/nova-iphone.mobileconfig",
  );

  const zipLink = page.getByRole("link", {
    name: /Download iOS SwiftUI Companion/i,
  });
  await expect(zipLink).toHaveAttribute(
    "href",
    "/downloads/nova-ios-companion.zip",
  );

  const apkRes = await request.get("/downloads/nova-companion-android.apk");
  expect(apkRes.status()).toBe(200);
  expect(apkRes.headers()["content-type"]).toContain(
    "application/vnd.android.package-archive",
  );
  const apkBody = await apkRes.body();
  expect(apkBody.subarray(0, 2).toString("utf8")).toBe("PK");

  const profileRes = await request.get("/downloads/nova-iphone.mobileconfig");
  expect(profileRes.status()).toBe(200);
  expect(profileRes.headers()["content-type"]).toContain(
    "application/x-apple-aspen-config",
  );
  expect(await profileRes.text()).toContain("<plist");

  const zipRes = await request.get("/downloads/nova-ios-companion.zip");
  expect(zipRes.status()).toBe(200);
  expect(zipRes.headers()["content-type"]).toContain("application/zip");
  expect((await zipRes.body()).subarray(0, 2).toString("utf8")).toBe("PK");

  if (
    manifest.packages.iphoneShortcut.available &&
    manifest.packages.iphoneShortcut.signed
  ) {
    const shortcutLink = page.getByRole("link", {
      name: /Download Apple Health Shortcut/i,
    });
    await expect(shortcutLink).toHaveAttribute(
      "href",
      "/downloads/nova-apple-health-sync.shortcut",
    );
    const shortcutRes = await request.get(
      "/downloads/nova-apple-health-sync.shortcut",
    );
    expect(shortcutRes.status()).toBe(200);
    expect(shortcutRes.headers()["content-type"]).toContain(
      "application/octet-stream",
    );
    expect((await shortcutRes.body()).byteLength).toBeGreaterThan(1000);
  }
});
