import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/wordmark";

// Public: LinkedIn and anyone else can read this without signing in.
// Every sentence describes what the code does. Change it together with the behaviour it describes.

export const metadata: Metadata = { title: "Privacy · LinkedIn Agent Hub" };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="cm-h3">{title}</h2>
      {children}
    </section>
  );
}

function List({ children }: { children: ReactNode }) {
  return <ul className="flex list-disc flex-col gap-2 pl-5">{children}</ul>;
}

function Scope({ children }: { children: string }) {
  return <code className="font-mono text-[14px]">{children}</code>;
}

export default function Privacy() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6 sm:py-16">
      <Link href="/" className="self-start">
        <Wordmark />
      </Link>
      <header className="flex flex-col gap-3">
        <h1 className="cm-h1">Privacy</h1>
        <p>
          LinkedIn Agent Hub is a private tool with one user: its owner, Abdelilah Dahou. AI agents write drafts of
          LinkedIn posts and profile texts in it, and the owner reviews them. Nobody else can have an account.
        </p>
        <p className="text-muted">Last changed on 31 December 2026.</p>
      </header>

      <Section title="What it gets from LinkedIn">
        <p>When the owner signs in, the hub asks LinkedIn for three permissions:</p>
        <List>
          <li>
            <Scope>openid</Scope> and <Scope>profile</Scope>, to know who is signing in.
          </li>
          <li>
            <Scope>w_member_social</Scope>, to post on LinkedIn as the owner. The hub uses it only to publish posts.
          </li>
        </List>
        <p>
          The hub reads two things from the profile: the member ID and the name. LinkedIn may send other basic details,
          such as the picture. The hub ignores them and does not store them. It does not ask for the email address,
          contacts, messages or earlier posts.
        </p>
        <p>LinkedIn also gives the hub an access token, which is the key that lets it publish.</p>
      </Section>

      <Section title="What it stores">
        <List>
          <li>
            The LinkedIn connection: member ID, name, permissions given, the date access ends, and the access token,
            which is encrypted.
          </li>
          <li>
            Posts and profile texts: the words and links, the agent&apos;s reasons, the owner&apos;s notes, their status
            and dates, and LinkedIn&apos;s ID or error message for a post that was sent.
          </li>
          <li>
            Agents: their name, app and dates. Their tokens are not stored, only the first characters and a
            fingerprint that cannot be turned back into the token.
          </li>
          <li>The owner&apos;s sign-ins: the member ID, start and end dates, and a fingerprint of the sign-in cookie.</li>
          <li>
            An activity log: what was done, when, and by the owner, an agent or the hub. It does not contain the text of
            posts.
          </li>
        </List>
      </Section>

      <Section title="How long it keeps it">
        <p>
          A sign-in lasts 7 days. Signing out deletes it, and expired ones are deleted the next time the owner signs in.
          LinkedIn decides when the access token stops working.
        </p>
        <p>
          Nothing else is deleted automatically. The connection, the drafts, the agents and the activity log stay until
          the owner deletes them from the database.
        </p>
      </Section>

      <Section title="What gets published">
        <p>
          Agents can only write drafts. A post goes to LinkedIn only after the owner approves its exact text and then
          chooses to publish it. Anyone can see it there. Profile texts are never sent to LinkedIn: the owner copies them
          by hand.
        </p>
      </Section>

      <Section title="Who handles the data">
        <List>
          <li>Vercel runs the site, so it handles every visit, including the visitor&apos;s IP address.</li>
          <li>
            Neon hosts the database. Each test version of the site gets its own copy of it, also at Neon.
          </li>
          <li>LinkedIn handles the sign-in and receives the posts the owner publishes.</li>
          <li>
            The owner&apos;s AI agents, such as Codex, Claude Code or Antigravity, can read their own drafts, the status
            and the owner&apos;s notes on them. They run outside the hub, with their own providers.
          </li>
        </List>
        <p>The hub does not send the data to anyone else.</p>
      </Section>

      <Section title="Cookies and tracking">
        <p>
          There is no tracking, no analytics and no advertising. The hub sets no cookie until someone starts to sign in.
          It then uses cookies only for that:
        </p>
        <List>
          <li>One that keeps the owner signed in, for 7 days.</li>
          <li>One that protects the trip to LinkedIn and back, for up to 10 minutes.</li>
          <li>
            Before the hub has an owner, one that shows a person their own name and member ID, encrypted, for 10 minutes.
          </li>
        </List>
      </Section>

      <Section title="If you are not the owner">
        <p>
          You can read this page and the home page. If you sign in with LinkedIn anyway, the hub receives your member ID,
          name and an access token, sees that you are not the owner, and turns you away. It stores none of them. The
          activity log only notes that a sign-in was refused, not whose it was.
        </p>
      </Section>

      <Section title="How to remove access and data">
        <p>
          To end the hub&apos;s access, open LinkedIn and go to Settings &amp; Privacy, Data privacy, Other applications,
          Permitted services, then remove the hub. This does not delete what the hub has stored.
        </p>
        <p>
          The hub has no delete button. The owner deletes stored data directly at Neon, in the database and in any copies
          made for test versions. Neon may keep a recent history of it for a short time. Posts already on LinkedIn are
          deleted on LinkedIn.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Abdelilah Dahou, through{" "}
          <a href="https://github.com/abdelilah-dahou" className="cm-link">
            github.com/abdelilah-dahou
          </a>
          .
        </p>
      </Section>
    </main>
  );
}
