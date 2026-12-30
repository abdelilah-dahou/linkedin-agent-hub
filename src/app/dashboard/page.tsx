import type { Metadata } from "next";
import { Suspense } from "react";
import { requireOwner } from "@/server/auth/owner";

export const metadata: Metadata = { title: "Dashboard · LinkedIn Agent Hub" };

async function Drafts() {
  await requireOwner();
  return (
    <div className="cm-card text-center">
      <h2 className="cm-h4">No drafts yet</h2>
      <p className="text-muted">Drafts from your agents will appear here.</p>
    </div>
  );
}

export default function Dashboard() {
  return (
    <>
      <h1 className="cm-h1">Dashboard</h1>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Drafts />
      </Suspense>
    </>
  );
}
