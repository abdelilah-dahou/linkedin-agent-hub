import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CopyButton } from "@/components/copy-button";
import { Wordmark } from "@/components/wordmark";
import { SETUP_COOKIE } from "@/server/auth/cookies";
import { openVisitor } from "@/server/auth/setup";
import { ownerLinkedinSub } from "@/server/env";

export const metadata: Metadata = { title: "First-time setup · LinkedIn Agent Hub" };

async function Visitor() {
  const visitor = openVisitor((await cookies()).get(SETUP_COOKIE)?.value);
  if (!visitor || ownerLinkedinSub()) redirect("/sign-in");
  return (
    <>
      <div className="cm-card flex flex-col gap-3">
        <p>
          LinkedIn says you are <strong>{visitor.name ?? "a member without a public name"}</strong>. Your member ID for
          this app is:
        </p>
        <p className="cm-code" data-testid="member-id">
          {visitor.sub}
        </p>
        <div>
          <CopyButton text={visitor.sub} label="Copy member ID" />
        </div>
      </div>
      <ol className="flex list-decimal flex-col gap-2 pl-5 text-muted">
        <li>Check that the name above is yours. If it is not, stop here.</li>
        <li>
          In Vercel, open this project, then Settings, then Environment Variables. Add{" "}
          <code className="font-mono text-ink">OWNER_LINKEDIN_SUB</code> with the ID above, for Production only.
        </li>
        <li>Redeploy the project so it reads the new value.</li>
        <li>
          Come back and{" "}
          <a href="/sign-in" className="cm-link">
            sign in
          </a>
          . From then on, only this LinkedIn account gets in.
        </li>
      </ol>
    </>
  );
}

export default function Setup() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-10 sm:py-16">
      <Wordmark />
      <header className="flex flex-col gap-2">
        <h1 className="cm-h1">Make this hub yours</h1>
        <p className="text-muted">
          This hub has no owner yet. You are not signed in, and nothing was saved. Only someone who can change its
          Vercel settings can choose the owner.
        </p>
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Visitor />
      </Suspense>
    </main>
  );
}
