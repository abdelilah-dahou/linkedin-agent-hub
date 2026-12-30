import { expect, type Page, test } from "@playwright/test";
import { agentCalls, expectFitsPhone, signIn } from "./fixtures";

/** An approved post, open in the owner's browser. */
async function approvedPost(page: Page, baseURL: string, words: string) {
  const text = `${words} ${Date.now()}`;
  const { id } = await agentCalls(baseURL, "create_post_draft", { text });
  await signIn(page);
  await page.goto(`/dashboard/posts/${id}`);
  await page.getByRole("button", { name: "Approve this text" }).click();
  await expect(page.getByText("You approved this text")).toBeVisible();
  return { id, text };
}

async function timesOnline(page: Page, text: string): Promise<number> {
  const posts: { commentary: string }[] = await (await page.request.get(`${process.env.E2E_LINKEDIN_URL}/posts`)).json();
  return posts.filter((post) => post.commentary.includes(text)).length;
}

async function publish(page: Page, button = "Publish to LinkedIn") {
  await page.getByRole("button", { name: button }).click();
  await page.getByRole("dialog").getByRole("button", { name: button }).click();
}

test("the owner publishes an approved post, once, even from two tabs @smoke", async ({ page, baseURL }) => {
  const { id, text } = await approvedPost(page, baseURL!, "Launch day");
  const secondTab = await page.context().newPage();
  await secondTab.goto(`/dashboard/posts/${id}`);
  await secondTab.getByRole("button", { name: "Publish to LinkedIn" }).click();

  await page.getByRole("button", { name: "Publish to LinkedIn" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Publish to LinkedIn" }).dblclick();
  await secondTab.getByRole("dialog").getByRole("button", { name: "Publish to LinkedIn" }).click();

  await expect(page.getByText("This post is on LinkedIn")).toBeVisible();
  await expect(page.getByRole("link", { name: "See it on LinkedIn" })).toHaveAttribute("href", /urn:li:share:\d+/);
  await expectFitsPhone(page);
  await secondTab.reload();
  await expect(secondTab.getByText("This post is on LinkedIn")).toBeVisible();
  expect(await timesOnline(page, text)).toBe(1);
  expect(await agentCalls(baseURL!, "get_my_draft", { id })).toMatchObject({ status: "published" });
});

test("a lost answer is never retried without the owner's word @smoke", async ({ page, baseURL }) => {
  const { text } = await approvedPost(page, baseURL!, "lost answer");
  await publish(page);
  await expect(page.getByText("This post may be on LinkedIn")).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish to LinkedIn" })).toHaveCount(0);
  await expectFitsPhone(page);
  await publish(page, "It is on LinkedIn");
  await expect(page.getByText("This post is on LinkedIn")).toBeVisible();
  expect(await timesOnline(page, text)).toBe(1);
});

test("a refused post shows LinkedIn's reason", async ({ page, baseURL }) => {
  await approvedPost(page, baseURL!, "refused content");
  await publish(page);
  await expect(page.getByText("LinkedIn refused the post: Content is not allowed")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("ended LinkedIn access asks the owner to reconnect", async ({ page, baseURL }) => {
  await approvedPost(page, baseURL!, "revoked access");
  await publish(page);
  await expect(page.getByText("LinkedIn access has ended", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Reconnect LinkedIn" }).click();
  await expect(page.getByText("Connected to LinkedIn as Olive Owner")).toBeVisible();
});
