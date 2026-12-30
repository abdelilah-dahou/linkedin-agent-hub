import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { createAgent as addAgent, findActiveAgentByToken, listAgents, revokeAgent } from "./agents";
import { generateAgentToken } from "./crypto";
import { getDb } from "./db";
import { agents, auditLog } from "./db/schema";
import { verifyAgentToken } from "./mcp/auth";

// Needs a migrated Postgres (CI provides one; locally: DATABASE_URL in the environment).
describe.runIf(process.env.DATABASE_URL)("agent tokens against the database", () => {
  const created: string[] = [];

  async function createAgent(revoked = false) {
    const { token, hash, prefix } = generateAgentToken();
    const [row] = await getDb()
      .insert(agents)
      .values({ name: `test-${prefix}`, client: "codex", tokenHash: hash, tokenPrefix: prefix, revokedAt: revoked ? new Date() : null })
      .returning({ id: agents.id });
    created.push(row.id);
    return { id: row.id, token };
  }

  afterAll(async () => {
    for (const id of created) await getDb().delete(agents).where(eq(agents.id, id));
  });

  it("finds an active agent by its token and records when it was used", async () => {
    const { id, token } = await createAgent();
    const agent = await findActiveAgentByToken(getDb(), token);
    expect(agent).toMatchObject({ id, client: "codex", trusted: false });
    const [row] = await getDb().select({ lastUsedAt: agents.lastUsedAt }).from(agents).where(eq(agents.id, id));
    expect(row.lastUsedAt).toBeInstanceOf(Date);
  });

  it("rejects revoked, unknown and malformed tokens", async () => {
    const { token } = await createAgent(true);
    expect(await findActiveAgentByToken(getDb(), token)).toBeNull();
    expect(await findActiveAgentByToken(getDb(), generateAgentToken().token)).toBeNull();
    expect(await findActiveAgentByToken(getDb(), "not-a-token")).toBeNull();
  });

  it("gives the MCP endpoint the agent and its scopes, never more", async () => {
    const { id, token } = await createAgent();
    const auth = await verifyAgentToken(new Request("http://localhost/api/mcp"), token);
    expect(auth).toMatchObject({ clientId: id, scopes: ["profile:read", "drafts:write"] });
    expect(await verifyAgentToken(new Request("http://localhost/api/mcp"), undefined)).toBeUndefined();
  });

  it("creates an agent whose token works until it is revoked", async () => {
    const name = `test-new-${Date.now()}`;
    const token = await addAgent(getDb(), { name, client: "claude" });
    const agent = await findActiveAgentByToken(getDb(), token!);
    expect(agent).toMatchObject({ name, client: "claude" });
    created.push(agent!.id);

    // The token is not kept anywhere the owner, or a leak, could read it back.
    const [stored] = await getDb().select().from(agents).where(eq(agents.id, agent!.id));
    expect(JSON.stringify(stored)).not.toContain(token);
    expect(JSON.stringify(await listAgents(getDb()))).not.toContain(stored.tokenHash);
    const audit = () => getDb().select().from(auditLog).where(eq(auditLog.target, `agent:${agent!.id}`));
    expect(JSON.stringify(await audit())).not.toContain(token);

    await revokeAgent(getDb(), agent!.id);
    await revokeAgent(getDb(), agent!.id);
    expect(await findActiveAgentByToken(getDb(), token!)).toBeNull();
    expect((await audit()).map((entry) => entry.action)).toEqual(["agent.created", "agent.revoked"]);
    await getDb().delete(auditLog).where(eq(auditLog.target, `agent:${agent!.id}`));
  });

  it("refuses a name that is already used", async () => {
    const { id } = await createAgent();
    const [{ name }] = await getDb().select({ name: agents.name }).from(agents).where(eq(agents.id, id));
    expect(await addAgent(getDb(), { name, client: "other" })).toBeNull();
  });
});
