import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge } from "@/components/badge";
import { ConfirmButton } from "@/components/confirm-button";
import { formatDate } from "@/components/format";
import { listAgents } from "@/server/agents";
import { requireOwner } from "@/server/auth/owner";
import { getDb } from "@/server/db";
import { appOrigin } from "@/server/env";
import { revoke } from "./actions";
import { NewAgentForm } from "./new-agent-form";

export const metadata: Metadata = { title: "Agents · LinkedIn Agent Hub" };

const clientNames = { claude: "Claude Code", codex: "Codex", antigravity: "Antigravity", other: "Other app" };

async function Agents() {
  await requireOwner();
  const agents = await listAgents(getDb());
  return (
    <>
      <NewAgentForm endpoint={`${appOrigin()}/api/mcp`} />
      {agents.length === 0 && <p className="text-muted">No agents yet. Add one above to get its token.</p>}
      <ul className="flex flex-col gap-3">
        {agents.map((agent) => (
          <li key={agent.id} className="cm-card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="cm-h4 break-words">{agent.name}</h2>
                {agent.revokedAt ? <Badge tone="neutral">Revoked</Badge> : <Badge tone="success">Active</Badge>}
              </div>
              <p className="text-[13px] leading-5 text-muted">
                {clientNames[agent.client]} · <span className="font-mono">{agent.tokenPrefix}…</span> · Added{" "}
                {formatDate(agent.createdAt)} ·{" "}
                {agent.lastUsedAt ? `Last used ${formatDate(agent.lastUsedAt)}` : "Never used"}
              </p>
            </div>
            {!agent.revokedAt && (
              <ConfirmButton
                label="Revoke access"
                title={`Revoke ${agent.name}?`}
                action={revoke}
                fields={{ id: agent.id }}
                variant="danger"
              >
                Its token stops working at once and cannot be restored. Drafts it already sent stay here.
              </ConfirmButton>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

export default function AgentsPage() {
  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="cm-h1">Agents</h1>
        <p className="text-muted">Each agent has its own token. Agents can only write drafts, never publish.</p>
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Agents />
      </Suspense>
    </>
  );
}
