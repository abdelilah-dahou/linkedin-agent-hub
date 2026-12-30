import { expect, test } from "@playwright/test";
import { connectAgent, e2eAgent, expectFitsPhone, signIn } from "./fixtures";

async function agentCalls(baseURL: string, name: string, args: Record<string, unknown>) {
  const client = await connectAgent(baseURL, e2eAgent().token);
  try {
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError).toBeFalsy();
    return result.structuredContent as { id: string; status: string; review_note: string | null };
  } finally {
    await client.close();
  }
}

test("the owner rejects, edits and approves a draft @smoke", async ({ page, baseURL }) => {
  const { id } = await agentCalls(baseURL!, "create_post_draft", { text: "We are hiring!\n\n<b>Not bold</b>" });
  await signIn(page);
  await page.locator(`a[href="/dashboard/posts/${id}"]`).click();
  // An agent's text is shown as text, never as HTML.
  await expect(page.getByTestId("post-body")).toContainText("<b>Not bold</b>");
  await expectFitsPhone(page);

  await page.getByLabel("What should change?").fill("Say which role");
  await page.getByRole("button", { name: "Reject with this note" }).click();
  await expect(page.getByText("Your note to the agent")).toBeVisible();
  expect(await agentCalls(baseURL!, "get_my_draft", { id })).toMatchObject({
    status: "rejected",
    review_note: "Say which role",
  });

  await agentCalls(baseURL!, "update_post_draft", { id, post: { text: "We are hiring a designer" } });
  await page.reload();
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("textbox", { name: "Post", exact: true }).fill("We are hiring a product designer");
  // A half-filled link is refused, and the owner's words stay in the form.
  await page.getByLabel("Link (optional)").fill("https://example.com/jobs");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("address and its title together")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Post", exact: true })).toHaveValue("We are hiring a product designer");
  await page.getByLabel("Link title").fill("Open roles");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByTestId("post-body")).toHaveText("We are hiring a product designer");

  await page.getByRole("button", { name: "Approve this text" }).click();
  await expect(page.getByText("You approved this text")).toBeVisible();

  await page.goto("/dashboard/activity");
  await expect(page.locator("li", { has: page.locator(`a[href="/dashboard/posts/${id}"]`) }).first()).toContainText(
    "You approved a post",
  );
  await expectFitsPhone(page);
});

test("a draft the agent changed cannot be approved from an old page @smoke", async ({ page, baseURL }) => {
  const { id } = await agentCalls(baseURL!, "create_post_draft", { text: "The text I read" });
  await signIn(page);
  await page.goto(`/dashboard/posts/${id}`);
  await expect(page.getByTestId("post-body")).toHaveText("The text I read");
  await agentCalls(baseURL!, "update_post_draft", { id, post: { text: "A different text" } });

  await page.getByRole("button", { name: "Approve this text" }).click();
  await expect(page.getByText("This post changed while you were reading it")).toBeVisible();
  await expect(page.getByTestId("post-body")).toHaveText("A different text");
  expect(await agentCalls(baseURL!, "get_my_draft", { id })).toMatchObject({ status: "pending" });
});

test("the owner copies a profile rewrite and marks it used", async ({ page, context, baseURL }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const text = `I help teams ship ${Date.now()}`;
  const { id } = await agentCalls(baseURL!, "propose_profile_rewrite", { section: "about", text });
  await signIn(page);
  await page.goto("/dashboard/profile");
  const card = page.getByRole("listitem").filter({ hasText: text });
  await card.getByRole("button", { name: "Copy text" }).click();
  await expect(card.getByText("Copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
  await expectFitsPhone(page);
  await card.getByRole("button", { name: "I used it" }).click();
  await expect(card.getByText("Used", { exact: true })).toBeVisible();
  expect(await agentCalls(baseURL!, "get_my_draft", { id })).toMatchObject({ status: "applied" });
});
