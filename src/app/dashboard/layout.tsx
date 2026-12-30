import { Suspense } from "react";
import { NavLink } from "@/components/nav-link";
import { Wordmark } from "@/components/wordmark";
import { signOut } from "./actions";
import { ConnectionNotice } from "./connection-notice";

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-4 px-4 py-3">
          <Wordmark />
          <form action={signOut}>
            <button type="submit" className="cm-btn cm-btn--secondary">
              Sign out
            </button>
          </form>
        </div>
        <nav aria-label="Dashboard" className="mx-auto flex w-full max-w-4xl gap-5 overflow-x-auto px-4">
          {/* The active tab depends on the address, which is not known while prerendering. */}
          <Suspense fallback={<span className="h-10" />}>
            <NavLink href="/dashboard">Posts</NavLink>
            <NavLink href="/dashboard/profile">Profile</NavLink>
            <NavLink href="/dashboard/agents">Agents</NavLink>
            <NavLink href="/dashboard/activity">Activity</NavLink>
          </Suspense>
        </nav>
      </header>
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-6 sm:py-10">
        <Suspense>
          <ConnectionNotice />
        </Suspense>
        {children}
      </main>
    </>
  );
}
