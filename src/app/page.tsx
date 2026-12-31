import Link from "next/link";
import { Wordmark } from "@/components/wordmark";

const steps = [
  {
    title: "Connect LinkedIn",
    body: "Sign in with LinkedIn so the hub can read your basic profile and publish the posts you approve.",
  },
  {
    title: "Add your agents",
    body: "Give Codex, Claude Code or Antigravity its own token for the MCP endpoint at /api/mcp. Revoke it at any time.",
  },
  {
    title: "Approve what goes live",
    body: "Agents only write drafts: posts, and rewrites of your headline, About and experience. You decide what is published.",
  },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6 sm:py-16">
      <Wordmark />
      <header className="flex flex-col gap-3">
        <h1 className="cm-h1">LinkedIn Agent Hub</h1>
        <p className="max-w-prose text-[17px] leading-[26px] text-muted">
          Your AI agents draft LinkedIn posts and profile rewrites. Nothing is published until you approve it.
        </p>
        <p>
          <Link href="/dashboard" className="cm-btn cm-btn--primary">
            Open the dashboard
          </Link>
        </p>
      </header>
      <ol className="flex flex-col gap-4">
        {steps.map((step, index) => (
          <li key={step.title} className="cm-card flex gap-4">
            <span className="cm-numeric w-6 shrink-0 text-red-text" aria-hidden>
              {index + 1}
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="cm-h4">{step.title}</h2>
              <p className="text-muted">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <footer>
        <Link href="/privacy" className="cm-link">
          Privacy
        </Link>
      </footer>
    </main>
  );
}
