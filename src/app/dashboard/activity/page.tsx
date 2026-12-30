import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { formatTime } from "@/components/format";
import { listAgents } from "@/server/agents";
import { readAudit } from "@/server/audit";
import { requireOwner } from "@/server/auth/owner";
import { getDb } from "@/server/db";

export const metadata: Metadata = { title: "Activity · LinkedIn Agent Hub" };

const labels: Record<string, string> = {
  sign_in: "signed in with LinkedIn",
  "sign_in.refused": "refused a sign-in by another LinkedIn member",
  "agent.created": "added an agent",
  "agent.revoked": "revoked an agent",
  "post.created": "drafted a post",
  "post.updated": "changed a post",
  "post.edited": "edited a post",
  "post.approved": "approved a post",
  "post.rejected": "rejected a post",
  "post.publish_started": "sent a post to LinkedIn",
  "post.published": "confirmed that a post is on LinkedIn",
  "post.publish_failed": "could not publish a post",
  "post.publish_unknown": "got no clear answer from LinkedIn about a post",
  "post.found_online": "found a post on LinkedIn",
  "post.not_online": "checked that a post is not on LinkedIn",
  "rewrite.proposed": "proposed a profile rewrite",
  "rewrite.applied": "used a profile rewrite",
  "rewrite.dismissed": "dismissed a profile rewrite",
};

async function Entries({ searchParams }: Pick<PageProps<"/dashboard/activity">, "searchParams">) {
  await requireOwner();
  const before = z.coerce.number().int().positive().safeParse((await searchParams).before);
  const [{ entries, next }, agents] = await Promise.all([
    readAudit(getDb(), before.success ? before.data : undefined),
    listAgents(getDb()),
  ]);
  const names = new Map(agents.map((agent) => [`agent:${agent.id}`, agent.name]));
  const who = (actor: string) =>
    actor === "owner" ? "You" : actor === "system" ? "The hub" : (names.get(actor) ?? "A removed agent");
  if (entries.length === 0) return <p className="text-muted">Nothing has happened yet.</p>;
  return (
    <>
      <ol className="cm-card flex flex-col !p-0">
        {entries.map((entry) => {
          const subject = entry.target ? names.get(entry.target) : undefined;
          const postId = entry.target?.startsWith("post:") ? entry.target.slice(5) : null;
          return (
            <li key={entry.id} className="flex flex-col gap-1 border-b border-line px-5 py-3 last:border-0">
              <span className="break-words">
                <strong>{who(entry.actor)}</strong> {labels[entry.action] ?? entry.action}
                {subject && `: ${subject}`}{" "}
                {postId && (
                  <Link href={`/dashboard/posts/${postId}`} className="cm-link">
                    Open
                  </Link>
                )}
              </span>
              <span className="text-xs text-muted">{formatTime(entry.at)}</span>
            </li>
          );
        })}
      </ol>
      {next && (
        <Link href={`/dashboard/activity?before=${next}`} className="cm-btn cm-btn--secondary self-start">
          Show older
        </Link>
      )}
    </>
  );
}

export default function ActivityPage({ searchParams }: PageProps<"/dashboard/activity">) {
  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="cm-h1">Activity</h1>
        <p className="text-muted">Everything you, your agents and the hub changed.</p>
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Entries searchParams={searchParams} />
      </Suspense>
    </>
  );
}
