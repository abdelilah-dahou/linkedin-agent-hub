import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Alert } from "@/components/alert";
import { formatTime } from "@/components/format";
import { requireOwner } from "@/server/auth/owner";
import { getDb } from "@/server/db";
import { currentStatus } from "@/server/drafts/publish";
import { getPost } from "@/server/drafts/review";
import { PostStatus } from "../status";
import { PostReview } from "./post-review";
import { PublishStatus } from "./publish-status";

export const metadata: Metadata = { title: "Review a post · LinkedIn Agent Hub" };

async function Post({ params }: Pick<PageProps<"/dashboard/posts/[id]">, "params">) {
  await requireOwner();
  const id = z.uuid().safeParse((await params).id);
  const found = id.success ? await getPost(getDb(), id.data) : null;
  if (!found) notFound();
  const { post, agentName, hash } = found;
  const status = currentStatus(post);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-[13px] text-muted">
        <PostStatus status={status} />
        <span>
          By {agentName ?? "a removed agent"} · Changed {formatTime(post.updatedAt)}
        </span>
      </div>
      <PublishStatus post={post} status={status} hash={hash} />
      {status === "rejected" && post.reviewNote && (
        <Alert tone="info" title="Your note to the agent">
          <p className="break-words whitespace-pre-wrap">{post.reviewNote}</p>
        </Alert>
      )}
      <PostReview
        id={post.id}
        hash={hash}
        content={{ body: post.body, linkUrl: post.linkUrl, linkTitle: post.linkTitle }}
        can={{
          approve: status === "pending" || status === "rejected",
          reject: status === "pending" || status === "approved" || status === "failed",
          edit: ["pending", "approved", "rejected", "failed"].includes(status),
        }}
      />
    </>
  );
}

export default function PostPage({ params }: PageProps<"/dashboard/posts/[id]">) {
  return (
    <>
      <Link href="/dashboard" className="cm-link self-start">
        All posts
      </Link>
      <h1 className="cm-h1">Review post</h1>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Post params={params} />
      </Suspense>
    </>
  );
}
