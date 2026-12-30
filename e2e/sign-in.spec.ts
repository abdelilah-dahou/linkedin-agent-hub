import { expect, type Page, test } from "@playwright/test";
import { actAs, SESSION_COOKIE, signIn } from "./fixtures";

async function sessionCookie(page: Page) {
  return (await page.context().cookies()).find((cookie) => cookie.name === SESSION_COOKIE);
}

test("the owner signs in with LinkedIn and signs out @smoke", async ({ page }) => {
  await signIn(page);
  await expect(page.getByText("Connected to LinkedIn as Olive Owner")).toBeVisible();
  expect(await sessionCookie(page)).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax" });

  const stolen = await sessionCookie(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  expect(await sessionCookie(page)).toBeUndefined();

  // Signing out ends the session on the server too: an old copy of the cookie is useless.
  await page.context().addCookies([stolen!]);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("another LinkedIn member is refused @smoke", async ({ page, baseURL }) => {
  await actAs(page, "stranger");
  await page.goto("/sign-in");
  await page.getByRole("link", { name: "Continue with LinkedIn" }).click();
  await expect(page.getByText("This hub belongs to someone else")).toBeVisible();
  expect(await sessionCookie(page)).toBeUndefined();
  await page.goto(`${baseURL}/dashboard`);
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("cancelling on LinkedIn explains itself", async ({ page }) => {
  await actAs(page, "cancel");
  await page.goto("/auth/linkedin");
  await expect(page.getByText("Sign-in was cancelled")).toBeVisible();
});

test("a sign-in this browser did not start is rejected @smoke", async ({ page, request }) => {
  // Someone else completes LinkedIn's page and sends the victim their return link, code and all.
  const noFollow = { maxRedirects: 0 };
  const start = await request.get("/auth/linkedin", noFollow);
  const consent = await request.get(start.headers().location, noFollow);
  const returnLink = consent.headers().location;
  expect(new URL(returnLink).searchParams.get("code")).toBeTruthy();

  await page.goto(returnLink);
  await expect(page.getByText("This sign-in link is no longer valid")).toBeVisible();
  expect(await sessionCookie(page)).toBeUndefined();
});

test("a made-up session cookie does not open the dashboard @smoke", async ({ page }) => {
  await page
    .context()
    .addCookies([{ name: SESSION_COOKIE, value: "A".repeat(43), domain: "127.0.0.1", path: "/", secure: true }]);
  for (const path of ["", "/profile", "/agents", "/activity", "/posts/8b9f4b7e-0c55-4f0e-9f43-5a3f1f7a3c11"]) {
    await page.goto(`/dashboard${path}`);
    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(page.getByText("Connected to LinkedIn")).toHaveCount(0);
  }
});

test("before an owner is set, a visitor only learns their own member ID @smoke", async ({ page }) => {
  const setupUrl = process.env.E2E_SETUP_URL!;
  await actAs(page, "stranger");
  await page.goto(`${setupUrl}/sign-in`);
  const asked = page.waitForRequest((request) => request.url().includes("/oauth/v2/authorization"));
  await page.getByRole("link", { name: "Continue with LinkedIn" }).click();
  expect(new URL((await asked).url()).searchParams.get("scope")).toBe("openid profile");

  await expect(page.getByRole("heading", { name: "Make this hub yours" })).toBeVisible();
  await expect(page.getByTestId("member-id")).toHaveText("stranger-sub");
  await expect(page.getByText("Sam Stranger")).toBeVisible();
  expect(await sessionCookie(page)).toBeUndefined();
  await page.goto(`${setupUrl}/dashboard`);
  await expect(page).toHaveURL(/\/sign-in$/);
});
