import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { recordAudit } from "../audit";
import type { Database } from "../db";
import { posts } from "../db/schema";
import { endAccess, postingAccess } from "../linkedin/connection";
import { sendPost } from "../linkedin/posts";
import { contentHash } from "./content";

// Publishing without ever posting twice:
//  1. One transaction moves the post from "approved" to "publishing" and commits. Only one click,
//     tab or retry can win it, because the row is locked and the status must match.
//  2. The winner sends the post to LinkedIn once.
//  3. A second transaction records the result. If the answer was lost, or this step never ran,
//     the post counts as "unknown" and only the owner can say whether it is online.

type PostRow = typeof posts.$inferSelect;
type Outcome = { error?: string };

/** Far longer than sendPost can take: after this, whoever was publishing is gone. */
const STALE_MS = 2 * 60 * 1000;

/** The status to show and act on: an attempt that never finished is "unknown". */
export function currentStatus(post: Pick<PostRow, "status" | "publishStartedAt">): PostRow["status"] {
  const startedAt = post.publishStartedAt?.getTime() ?? 0;
  return post.status === "publishing" && Date.now() - startedAt > STALE_MS ? "unknown" : post.status;
}

async function claim(db: Database, id: string, seenHash: string) {
  return db.transaction(async (tx) => {
    const [post] = await tx.select().from(posts).where(eq(posts.id, id)).for("update");
    if (!post) return { error: "This post no longer exists." };
    if (post.status !== "approved" && post.status !== "failed") {
      return { error: `This post is ${currentStatus(post)}, so it was not sent.` };
    }
    // What goes out is what is stored now: it must be what was approved and what is on the owner's screen.
    const hash = contentHash(post);
    if (hash !== post.approvedHash || hash !== seenHash) {
      return { error: "This text is not the one you approved. Read it and approve it again." };
    }
    const access = await postingAccess(tx);
    if ("error" in access) return access;

    const attempt = randomUUID();
    const startedAt = new Date();
    await tx
      .update(posts)
      .set({ status: "publishing", publishAttempt: attempt, publishStartedAt: startedAt, error: null })
      .where(eq(posts.id, id));
    await recordAudit(tx, { actor: "owner", action: "post.publish_started", target: `post:${id}` });
    return { post, access, attempt, startedAt };
  });
}

/** Publishes an approved post, once. */
export async function publishPost(db: Database, id: string, seenHash: string): Promise<Outcome> {
  const claimed = await claim(db, id, seenHash);
  if ("error" in claimed) return { error: claimed.error };
  const { post, access, attempt, startedAt } = claimed;

  const outcome = await sendPost(access, post);

  return db.transaction(async (tx) => {
    const now = new Date();
    const result = { status: "unknown" as PostRow["status"], action: "post.publish_unknown", error: null as string | null };
    if (outcome.kind === "published") Object.assign(result, { status: "published", action: "post.published" });
    if (outcome.kind === "refused") {
      const error = outcome.status === 401 ? await endAccess(tx, startedAt) : outcome.reason;
      Object.assign(result, { status: "failed", action: "post.publish_failed", error });
    }
    await tx
      .update(posts)
      .set({
        status: result.status,
        error: result.error,
        linkedinPostUrn: outcome.kind === "published" ? outcome.urn : null,
        publishedAt: outcome.kind === "published" ? now : null,
        updatedAt: now,
      })
      .where(and(eq(posts.id, id), eq(posts.publishAttempt, attempt), eq(posts.status, "publishing")));
    await recordAudit(tx, { actor: "system", action: result.action, target: `post:${id}` });
    return {};
  });
}

/** The owner looked on LinkedIn and says whether an "unknown" post is there. */
export async function resolveUnknown(db: Database, id: string, isOnline: boolean): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const [post] = await tx.select().from(posts).where(eq(posts.id, id)).for("update");
    if (!post || currentStatus(post) !== "unknown") return { error: "This post no longer needs an answer." };
    const now = new Date();
    await tx
      .update(posts)
      .set({
        // Not online: back to approved. The text did not change, so its approval still holds.
        status: isOnline ? "published" : "approved",
        publishedAt: isOnline ? post.publishStartedAt : null,
        publishAttempt: null,
        updatedAt: now,
      })
      .where(eq(posts.id, id));
    const action = isOnline ? "post.found_online" : "post.not_online";
    await recordAudit(tx, { actor: "owner", action, target: `post:${id}` });
    return {};
  });
}
