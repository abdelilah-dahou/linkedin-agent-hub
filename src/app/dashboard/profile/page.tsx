import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge } from "@/components/badge";
import { CopyButton } from "@/components/copy-button";
import { formatDate } from "@/components/format";
import { SubmitButton } from "@/components/submit-button";
import { requireOwner } from "@/server/auth/owner";
import { getDb } from "@/server/db";
import { listRewrites } from "@/server/drafts/review";
import { decide } from "./actions";

export const metadata: Metadata = { title: "Profile rewrites · LinkedIn Agent Hub" };

const sections = { headline: "Headline", about: "About", experience: "Experience" };

type Row = Awaited<ReturnType<typeof listRewrites>>[number];

function heading({ rewrite }: Row): string {
  return rewrite.title ? `${sections[rewrite.section]}: ${rewrite.title}` : sections[rewrite.section];
}

function NewRewrite({ row }: { row: Row }) {
  const { rewrite, agentName } = row;
  return (
    <li className="cm-card flex flex-col gap-4">
      <div>
        <h2 className="cm-h4 break-words">{heading(row)}</h2>
        <p className="text-[13px] text-muted">
          By {agentName ?? "a removed agent"} · {formatDate(rewrite.createdAt)} · {rewrite.body.length} characters
        </p>
      </div>
      <p className="cm-code !font-sans !text-[15px] !leading-[22px]">{rewrite.body}</p>
      {rewrite.rationale && <p className="break-words text-muted">{rewrite.rationale}</p>}
      <div className="flex flex-wrap gap-2">
        <CopyButton text={rewrite.body} label="Copy text" />
        <form action={decide}>
          <input type="hidden" name="id" value={rewrite.id} />
          <input type="hidden" name="status" value="applied" />
          <SubmitButton variant="secondary">I used it</SubmitButton>
        </form>
      </div>
      <form action={decide} className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-end">
        <input type="hidden" name="id" value={rewrite.id} />
        <input type="hidden" name="status" value="dismissed" />
        <div className="cm-field flex-1">
          <label htmlFor={`note-${rewrite.id}`}>Note to the agent (optional)</label>
          <input id={`note-${rewrite.id}`} name="note" className="cm-input" maxLength={1000} autoComplete="off" />
        </div>
        <SubmitButton variant="danger">Dismiss</SubmitButton>
      </form>
    </li>
  );
}

async function Rewrites() {
  await requireOwner();
  const [waiting, decided] = await Promise.all([listRewrites(getDb(), "new"), listRewrites(getDb(), "decided")]);
  return (
    <>
      {waiting.length === 0 && <p className="text-muted">No rewrites waiting. Ask an agent to propose one.</p>}
      <ul className="flex flex-col gap-4">
        {waiting.map((row) => (
          <NewRewrite key={row.rewrite.id} row={row} />
        ))}
      </ul>
      {decided.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="cm-h3">Done</h2>
          <ul className="flex flex-col gap-3">
            {decided.map((row) => (
              <li key={row.rewrite.id} className="cm-card flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="cm-h4 break-words">{heading(row)}</h3>
                  {row.rewrite.status === "applied" ? (
                    <Badge tone="success">Used</Badge>
                  ) : (
                    <Badge tone="neutral">Dismissed</Badge>
                  )}
                </div>
                <p className="line-clamp-3 break-words text-muted">{row.rewrite.body}</p>
                {row.rewrite.reviewNote && <p className="break-words">Your note: {row.rewrite.reviewNote}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export default function ProfilePage() {
  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="cm-h1">Profile rewrites</h1>
        <p className="text-muted">
          LinkedIn does not let apps edit profiles. Copy the text you like and paste it into your profile yourself.
        </p>
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Rewrites />
      </Suspense>
    </>
  );
}
