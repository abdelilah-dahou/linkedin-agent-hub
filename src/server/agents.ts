import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { recordAudit } from "./audit";
import { generateAgentToken, hashAgentToken, isAgentTokenFormat } from "./crypto";
import type { Database } from "./db";
import { agents } from "./db/schema";

export interface ActiveAgent {
  id: string;
  name: string;
  client: (typeof agents.$inferSelect)["client"];
  trusted: boolean;
}

/** The agent a bearer token belongs to, or null if the token is unknown, malformed or revoked. */
export async function findActiveAgentByToken(db: Database, token: string): Promise<ActiveAgent | null> {
  // Reject garbage before touching the database.
  if (!isAgentTokenFormat(token)) return null;

  const [agent] = await db
    .select({ id: agents.id, name: agents.name, client: agents.client, trusted: agents.trusted })
    .from(agents)
    .where(and(eq(agents.tokenHash, hashAgentToken(token)), isNull(agents.revokedAt)))
    .limit(1);
  if (!agent) return null;

  await db.update(agents).set({ lastUsedAt: new Date() }).where(eq(agents.id, agent.id));
  return agent;
}

type AgentClient = ActiveAgent["client"];

/** Adds an agent and returns its token, which cannot be read again. Null if the name is taken. */
export async function createAgent(db: Database, input: { name: string; client: AgentClient }): Promise<string | null> {
  const { token, hash, prefix } = generateAgentToken();
  return db.transaction(async (tx) => {
    const [agent] = await tx
      .insert(agents)
      .values({ ...input, tokenHash: hash, tokenPrefix: prefix })
      .onConflictDoNothing({ target: agents.name })
      .returning({ id: agents.id });
    if (!agent) return null;
    await recordAudit(tx, { actor: "owner", action: "agent.created", target: `agent:${agent.id}`, detail: input });
    return token;
  });
}

/** Every agent, for the dashboard. The token hash stays behind. */
export async function listAgents(db: Database) {
  return db
    .select({
      id: agents.id,
      name: agents.name,
      client: agents.client,
      tokenPrefix: agents.tokenPrefix,
      createdAt: agents.createdAt,
      lastUsedAt: agents.lastUsedAt,
      revokedAt: agents.revokedAt,
    })
    .from(agents)
    .orderBy(asc(agents.createdAt));
}

/** Ends an agent's access for good. Its drafts stay. Does nothing if it was already revoked. */
export async function revokeAgent(db: Database, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    const revoked = await tx
      .update(agents)
      .set({ revokedAt: new Date() })
      .where(and(eq(agents.id, id), isNull(agents.revokedAt)))
      .returning({ id: agents.id });
    if (revoked.length > 0) await recordAudit(tx, { actor: "owner", action: "agent.revoked", target: `agent:${id}` });
  });
}
