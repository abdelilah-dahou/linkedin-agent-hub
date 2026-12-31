import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Alert } from "@/components/alert";
import { Wordmark } from "@/components/wordmark";

export const metadata: Metadata = { title: "Sign in · LinkedIn Agent Hub" };

const problems: Record<string, { title: string; body: string }> = {
  not_configured: {
    title: "Sign-in is not set up yet",
    body: "The app's LinkedIn settings are missing. The README lists the values to add in Vercel.",
  },
  not_owner: {
    title: "This hub belongs to someone else",
    body: "Only its owner can sign in. Nothing from your LinkedIn account was kept. If you are the owner, check that you used the right LinkedIn account.",
  },
  cancelled: { title: "Sign-in was cancelled", body: "You closed LinkedIn's page before allowing access. Start again when you are ready." },
  state: {
    title: "This sign-in link is no longer valid",
    body: "It was too old, already used, or opened in another browser. Start again from the button below.",
  },
  failed: { title: "LinkedIn sign-in did not work", body: "LinkedIn did not complete the sign-in. Try again in a minute." },
};

async function Problem({ searchParams }: Pick<PageProps<"/sign-in">, "searchParams">) {
  const { error } = await searchParams;
  const problem = typeof error === "string" && Object.hasOwn(problems, error) ? problems[error] : null;
  if (!problem) return null;
  return (
    <Alert tone="danger" title={problem.title}>
      {problem.body}
    </Alert>
  );
}

export default function SignIn({ searchParams }: PageProps<"/sign-in">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-10">
      <Wordmark />
      <Suspense>
        <Problem searchParams={searchParams} />
      </Suspense>
      <div className="cm-card flex flex-col gap-4">
        <h1 className="cm-h3">Sign in</h1>
        <p className="text-muted">
          Only the owner of this hub can sign in. LinkedIn will ask you to let the hub read your name and publish the
          posts you approve.
        </p>
        <a href="/auth/linkedin" className="cm-btn cm-btn--primary">
          Continue with LinkedIn
        </a>
      </div>
      <Link href="/privacy" className="cm-link self-start">
        Privacy
      </Link>
    </main>
  );
}
