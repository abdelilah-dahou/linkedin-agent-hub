import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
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

/** Connects to the MCP endpoint the way an agent does. Close the client when done. */
export async function connectAgent(baseURL: string, token: string): Promise<Client> {
  const client = new Client({ name: "e2e", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL("/api/mcp", baseURL), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  await client.connect(transport);
  return client;
}

/** Fails if the page scrolls sideways at a small phone's width. */
export async function expectFitsPhone(page: Page): Promise<void> {
  await page.setViewportSize({ width: 360, height: 740 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** One tool call as this run's agent. Fails if the tool refuses. */
export async function agentCalls(baseURL: string, name: string, args: Record<string, unknown>) {
  const client = await connectAgent(baseURL, e2eAgent().token);
  try {
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError).toBeFalsy();
    return result.structuredContent as { id: string; status: string; review_note: string | null };
  } finally {
    await client.close();
  }
}
