import "server-only";
import { and, count, desc, eq } from "drizzle-orm";
import { recordAudit } from "../audit";
import type { Database } from "../db";
import { posts, profileSuggestions } from "../db/schema";
import { type PostContent, type Rewrite, toColumns } from "./content";

// What an agent may do with drafts: write its own, and read its own. Every query here is
// limited to the calling agent, and nothing here approves or publishes.

/** Keeps a runaway agent from burying the owner in drafts. */
const MAX_WAITING = 50;
const LIST_LIMIT = 50;

type PostRow = typeof posts.$inferSelect;
/** What an agent can still change. Changing an approved post sends it back for review. */
const EDITABLE: readonly PostRow["status"][] = ["pending", "approved", "rejected", "failed"];

/** A problem the agent can understand and fix. The message is safe to return. */
export class DraftError extends Error {}

function postForAgent(post: PostRow) {
  return {
    kind: "post" as const,
    id: post.id,
    status: post.status,
    text: post.body,
    link_url: post.linkUrl,
    link_title: post.linkTitle,
    review_note: post.reviewNote,
    updated_at: post.updatedAt.toISOString(),
    published_at: post.publishedAt?.toISOString() ?? null,
  };
}

function rewriteForAgent(rewrite: typeof profileSuggestions.$inferSelect) {
  return {
    kind: "profile_rewrite" as const,
    id: rewrite.id,
    status: rewrite.status,
    section: rewrite.section,
    role: rewrite.title,
    text: rewrite.body,
    rationale: rewrite.rationale,
    review_note: rewrite.reviewNote,
    created_at: rewrite.createdAt.toISOString(),
  };
}

export async function createPostDraft(db: Database, agentId: string, content: PostContent) {
  return db.transaction(async (tx) => {
    const [waiting] = await tx
      .select({ n: count() })
      .from(posts)
      .where(and(eq(posts.agentId, agentId), eq(posts.status, "pending")));
    if (waiting.n >= MAX_WAITING) {
      throw new DraftError(`You already have ${MAX_WAITING} posts waiting for review. Update one of those instead.`);
    }
    const [post] = await tx
      .insert(posts)
      .values({ agentId, ...toColumns(content) })
      .returning();
    await recordAudit(tx, { actor: `agent:${agentId}`, action: "post.created", target: `post:${post.id}` });
    return postForAgent(post);
  });
}

export async function updatePostDraft(db: Database, agentId: string, id: string, content: PostContent) {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({ status: posts.status })
      .from(posts)
      .where(and(eq(posts.id, id), eq(posts.agentId, agentId)))
      .for("update");
    if (!current) throw new DraftError("You have no post with this id.");
    if (!EDITABLE.includes(current.status)) throw new DraftError(`This post is ${current.status} and cannot be changed.`);
    const [post] = await tx
      .update(posts)
      .set({
        ...toColumns(content),
        // Back to the owner: an approval covers only the exact text they read.
        status: "pending",
        approvedHash: null,
        decidedAt: null,
        error: null,
        updatedAt: new Date(),
      })
      .where(eq(posts.id, id))
      .returning();
    await recordAudit(tx, {
      actor: `agent:${agentId}`,
      action: "post.updated",
      target: `post:${id}`,
      detail: { was: current.status },
    });
    return postForAgent(post);
  });
}

export async function proposeRewrite(db: Database, agentId: string, rewrite: Rewrite) {
  return db.transaction(async (tx) => {
    const [waiting] = await tx
      .select({ n: count() })
      .from(profileSuggestions)
      .where(and(eq(profileSuggestions.agentId, agentId), eq(profileSuggestions.status, "new")));
    if (waiting.n >= MAX_WAITING) throw new DraftError(`You already have ${MAX_WAITING} rewrites waiting for review.`);
    const [row] = await tx
      .insert(profileSuggestions)
      .values({
        agentId,
        section: rewrite.section,
        title: rewrite.section === "experience" ? rewrite.role : null,
        body: rewrite.text,
        rationale: rewrite.rationale,
      })
      .returning();
    await recordAudit(tx, {
      actor: `agent:${agentId}`,
      action: "rewrite.proposed",
      target: `rewrite:${row.id}`,
      detail: { section: rewrite.section },
    });
    return rewriteForAgent(row);
  });
}

/** The agent's latest posts and rewrites, newest first, each with its review result. */
export async function listOwnDrafts(db: Database, agentId: string) {
  const ownPosts = await db
    .select()
    .from(posts)
    .where(eq(posts.agentId, agentId))
    .orderBy(desc(posts.createdAt))
    .limit(LIST_LIMIT);
  const ownRewrites = await db
    .select()
    .from(profileSuggestions)
    .where(eq(profileSuggestions.agentId, agentId))
    .orderBy(desc(profileSuggestions.createdAt))
    .limit(LIST_LIMIT);
  return { posts: ownPosts.map(postForAgent), profile_rewrites: ownRewrites.map(rewriteForAgent) };
}

export async function getOwnDraft(db: Database, agentId: string, id: string) {
  const [post] = await db
    .select()
    .from(posts)
    .where(and(eq(posts.id, id), eq(posts.agentId, agentId)));
  if (post) return postForAgent(post);
  const [rewrite] = await db
    .select()
    .from(profileSuggestions)
    .where(and(eq(profileSuggestions.id, id), eq(profileSuggestions.agentId, agentId)));
  if (rewrite) return rewriteForAgent(rewrite);
  throw new DraftError("You have no draft with this id.");
}
