import { expect, test } from "@playwright/test";

test("the home page explains the three steps @smoke", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "LinkedIn Agent Hub" })).toBeVisible();
  for (const step of ["Connect LinkedIn", "Add your agents", "Approve what goes live"]) {
    await expect(page.getByRole("heading", { level: 2, name: step })).toBeVisible();
  }
});

test("the health check reports the database @smoke", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ ok: true, database: "up", version: "dev" });
});

test("no other site can frame the app @smoke", async ({ request }) => {
  const headers = (await request.get("/")).headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-frame-options"]).toBe("DENY");
});

test("the home page fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
