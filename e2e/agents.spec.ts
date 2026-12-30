import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { connectAgent, expectFitsPhone, signIn, testDatabase } from "./fixtures";

test("the owner creates an agent token, sees it once, and revokes it @smoke", async ({ page, baseURL }) => {
  const name = `e2e-new-${randomUUID().slice(0, 8)}`;
  await signIn(page);
  await page.getByRole("link", { name: "Agents" }).click();
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create token" }).click();
  const token = (await page.getByTestId("new-token").innerText()).trim();

  const client = await connectAgent(baseURL!, token);
  expect((await client.callTool({ name: "whoami", arguments: {} })).structuredContent).toMatchObject({ agent: name });
  await client.close();

  await expectFitsPhone(page);

  // Shown once: neither the page nor its source has it any more.
  await page.reload();
  const row = page.getByRole("listitem").filter({ hasText: name });
  await expect(row.getByText("Active")).toBeVisible();
  expect(await page.content()).not.toContain(token);

  await row.getByRole("button", { name: "Revoke access" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Revoke access" }).click();
  await expect(row.getByText("Revoked")).toBeVisible();
  await expect(connectAgent(baseURL!, token)).rejects.toThrow();

  const db = testDatabase();
  await db.query("delete from agents where name = $1", [name]);
  await db.end();
});
