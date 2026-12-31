import { expect, test } from "@playwright/test";
import { expectFitsPhone } from "./fixtures";

for (const from of ["/", "/sign-in"]) {
  test(`anyone can open the privacy page from ${from}, without a session or a cookie @smoke`, async ({ page }) => {
    await page.goto(from);
    await page.getByRole("link", { name: "Privacy" }).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
    // The page says that visiting sets no cookie.
    expect(await page.context().cookies()).toEqual([]);
  });
}

test("the privacy page answers directly and fits a phone @smoke", async ({ page }) => {
  const response = await page.goto("/privacy");
  expect(response?.status()).toBe(200);
  expect(response?.request().redirectedFrom()).toBeNull();
  await expectFitsPhone(page);
});

test("every dashboard page still sends a visitor without a session to sign-in @smoke", async ({ page }) => {
  for (const path of ["", "/profile", "/agents", "/activity", "/posts/8b9f4b7e-0c55-4f0e-9f43-5a3f1f7a3c11"]) {
    await page.goto(`/dashboard${path}`);
    await expect(page).toHaveURL(/\/sign-in$/);
  }
});
