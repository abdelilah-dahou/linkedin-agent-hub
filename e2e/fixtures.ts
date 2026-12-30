import { expect, type Page } from "@playwright/test";
import { Pool } from "pg";

/**
 * The agent global-setup creates for this run. Setup and tests run in different
 * processes, so its name and token travel through environment variables.
 */
export function e2eAgent(): { name: string; token: string } {
  const name = process.env.E2E_AGENT_NAME;
  const token = process.env.E2E_AGENT_TOKEN;
  if (!name || !token) throw new Error("e2e/global-setup.ts did not run.");
  return { name, token };
}

export function testDatabase(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("E2E needs DATABASE_URL pointing at a migrated, throwaway database.");
  return new Pool({ connectionString, max: 1 });
}

export const SESSION_COOKIE = "__Host-lah_session";

/** Chooses who is signed in to the fake LinkedIn in this browser (see fake-linkedin.mjs). */
export async function actAs(page: Page, member: "owner" | "stranger" | "cancel"): Promise<void> {
  await page.context().addCookies([{ name: "fake_member", value: member, domain: "127.0.0.1", path: "/" }]);
}

export async function signIn(page: Page): Promise<void> {
  await page.goto("/sign-in");
  await page.getByRole("link", { name: "Continue with LinkedIn" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}
