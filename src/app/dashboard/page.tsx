import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { formatTime } from "@/components/format";
import { requireOwner } from "@/server/auth/owner";
import { getDb } from "@/server/db";
import { currentStatus } from "@/server/drafts/publish";
import { countNewRewrites, listPosts } from "@/server/drafts/review";
import { PostStatus } from "./posts/status";

export const metadata: Metadata = { title: "Posts · LinkedIn Agent Hub" };

const groups = [
  { title: "Waiting for you", statuses: ["pending", "unknown"] },
  { title: "Approved, not published", statuses: ["approved", "failed", "publishing"] },
  { title: "Done", statuses: ["published", "rejected"] },
];

async function Posts() {
  await requireOwner();
  const [posts, newRewrites] = await Promise.all([listPosts(getDb()), countNewRewrites(getDb())]);
  return (
    <>
      {newRewrites > 0 && (
        <p>
          <Link href="/dashboard/profile" className="cm-link">
            {newRewrites === 1 ? "1 profile rewrite" : `${newRewrites} profile rewrites`}
          </Link>{" "}
          to look at.
        </p>
      )}
      {posts.length === 0 && (
        <div className="cm-card text-center">
          <h2 className="cm-h4">No drafts yet</h2>
          <p className="text-muted">Add an agent, connect it, and ask it to draft a post. It will appear here.</p>
        </div>
      )}
      {groups.map(({ title, statuses }) => {
        const inGroup = posts.filter(({ post }) => statuses.includes(currentStatus(post)));
        if (inGroup.length === 0) return null;
        return (
          <section key={title} className="flex flex-col gap-3">
            <h2 className="cm-h3">{title}</h2>
            <ul className="flex flex-col gap-3">
              {inGroup.map(({ post, agentName }) => (
                <li key={post.id}>
                  <Link href={`/dashboard/posts/${post.id}`} className="cm-card flex flex-col gap-2 hover:border-line-strong">
                    <span className="line-clamp-3 break-words whitespace-pre-wrap">{post.body}</span>
                    <span className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
                      <PostStatus status={currentStatus(post)} />
                      {agentName ?? "Removed agent"} · {formatTime(post.updatedAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

export default function PostsPage() {
  return (
    <>
      <h1 className="cm-h1">Posts</h1>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Posts />
      </Suspense>
    </>
  );
}
