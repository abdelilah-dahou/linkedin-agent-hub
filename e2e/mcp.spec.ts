import { expect, test } from "@playwright/test";
import { connectAgent, e2eAgent } from "./fixtures";

// The journey every agent takes: connect to /api/mcp with its token, list tools, call one.

test("an agent connects with its token and identifies itself @smoke", async ({ baseURL }) => {
  const agent = e2eAgent();
  if (!baseURL) throw new Error("No baseURL configured.");
  const client = await connectAgent(baseURL, agent.token);
  try {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toContain("whoami");

    const result = await client.callTool({ name: "whoami", arguments: {} });
    expect(result.structuredContent).toEqual({ agent: agent.name, client: "claude" });
  } finally {
    await client.close();
  }
});

test("the MCP endpoint turns away requests without a valid token @smoke", async ({ request }) => {
  const body = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} };
  const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" };

  const anonymous = await request.post("/api/mcp", { data: body, headers });
  expect(anonymous.status()).toBe(401);

  const forged = await request.post("/api/mcp", {
    data: body,
    headers: { ...headers, authorization: `Bearer lah_${"x".repeat(43)}` },
  });
  expect(forged.status()).toBe(401);
});

test("an agent drafts a post and a rewrite, and has no way to approve or publish @smoke", async ({ baseURL }) => {
  const client = await connectAgent(baseURL!, e2eAgent().token);
  try {
    // The complete list of what an agent can do. Approving and publishing must never join it.
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      "create_post_draft",
      "get_my_draft",
      "list_my_drafts",
      "propose_profile_rewrite",
      "update_post_draft",
      "whoami",
    ]);

    const created = await client.callTool({ name: "create_post_draft", arguments: { text: "First draft" } });
    const { id } = created.structuredContent as { id: string };
    expect(created.structuredContent).toMatchObject({ status: "pending" });

    // Asking for a status does not grant it.
    const pushed = await client.callTool({
      name: "update_post_draft",
      arguments: { id, post: { text: "Second draft", status: "approved" }, status: "approved" },
    });
    const read = await client.callTool({ name: "get_my_draft", arguments: { id } });
    expect(read.structuredContent).toMatchObject({
      status: "pending",
      text: pushed.isError ? "First draft" : "Second draft",
    });

    const rewrite = { section: "headline", text: "x".repeat(221) };
    expect((await client.callTool({ name: "propose_profile_rewrite", arguments: rewrite })).isError).toBe(true);
    rewrite.text = "I build tools for small teams";
    await client.callTool({ name: "propose_profile_rewrite", arguments: rewrite });
    const listed = await client.callTool({ name: "list_my_drafts", arguments: {} });
    expect(listed.structuredContent).toMatchObject({
      profile_rewrites: expect.arrayContaining([expect.objectContaining({ status: "new", text: rewrite.text })]),
    });
  } finally {
    await client.close();
  }
});
