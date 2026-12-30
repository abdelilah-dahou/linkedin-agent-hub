import "server-only";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { recordAudit } from "../audit";
import type { Database } from "../db";
import { agents, posts, profileSuggestions } from "../db/schema";
import { contentHash, type PostContent, toColumns } from "./content";

// The owner's side of review. Only Server Actions that have called requireOwner() use this.

type PostRow = typeof posts.$inferSelect;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Outcome = { error?: string };

const CHANGED = "This post changed while you were reading it. The new version is below: read it, then decide.";

/** An action on a post, by someone who has read the version with this fingerprint. */
interface Reading {
  id: string;
  seenHash: string;
}

/** Locks the post and runs `change`, unless it moved on or its content is not what the owner read. */
async function changePost(
  db: Database,
  { id, seenHash }: Reading,
  from: readonly PostRow["status"][],
  change: (tx: Transaction, post: PostRow) => Promise<void>,
): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const [post] = await tx.select().from(posts).where(eq(posts.id, id)).for("update");
    if (!post) return { error: "This post no longer exists." };
    if (contentHash(post) !== seenHash) return { error: CHANGED };
    if (!from.includes(post.status)) return { error: `This post is already ${post.status}.` };
    await change(tx, post);
    return {};
  });
}

/** Approves exactly the text the owner read. */
export function approvePost(db: Database, reading: Reading): Promise<Outcome> {
  return changePost(db, reading, ["pending", "rejected"], async (tx) => {
    const now = new Date();
    await tx
      .update(posts)
      .set({ status: "approved", approvedHash: reading.seenHash, reviewNote: null, decidedAt: now, updatedAt: now })
      .where(eq(posts.id, reading.id));
    await recordAudit(tx, { actor: "owner", action: "post.approved", target: `post:${reading.id}` });
  });
}

export function rejectPost(db: Database, reading: Reading, note: string): Promise<Outcome> {
  return changePost(db, reading, ["pending", "approved", "failed"], async (tx, post) => {
    const now = new Date();
    await tx
      .update(posts)
      .set({ status: "rejected", approvedHash: null, reviewNote: note, decidedAt: now, updatedAt: now })
      .where(eq(posts.id, reading.id));
    const target = `post:${reading.id}`;
    await recordAudit(tx, { actor: "owner", action: "post.rejected", target, detail: { was: post.status } });
  });
}

/** Saves the owner's edit. It still has to be approved: an approval covers one exact text. */
export function editPost(db: Database, reading: Reading, content: PostContent): Promise<Outcome> {
  return changePost(db, reading, ["pending", "approved", "rejected", "failed"], async (tx, post) => {
    await tx
      .update(posts)
      .set({
        ...toColumns(content),
        status: "pending",
        approvedHash: null,
        decidedAt: null,
        error: null,
        updatedAt: new Date(),
      })
      .where(eq(posts.id, reading.id));
    const target = `post:${reading.id}`;
    await recordAudit(tx, { actor: "owner", action: "post.edited", target, detail: { was: post.status } });
  });
}

function postsWithAgent(db: Database) {
  return db.select({ post: posts, agentName: agents.name }).from(posts).leftJoin(agents, eq(posts.agentId, agents.id));
}

const RECENT = 30;

/** Everything that needs the owner, and the latest of the rest. */
export async function listPosts(db: Database) {
  const open: PostRow["status"][] = ["pending", "approved", "failed", "publishing", "unknown"];
  const waiting = await postsWithAgent(db).where(inArray(posts.status, open)).orderBy(desc(posts.updatedAt));
  const done = await postsWithAgent(db)
    .where(inArray(posts.status, ["published", "rejected"]))
    .orderBy(desc(posts.updatedAt))
    .limit(RECENT);
  return [...waiting, ...done];
}

export async function getPost(db: Database, id: string) {
  const [row] = await postsWithAgent(db).where(eq(posts.id, id));
  return row ? { ...row, hash: contentHash(row.post) } : null;
}

export async function listRewrites(db: Database, status: "new" | "decided") {
  return db
    .select({ rewrite: profileSuggestions, agentName: agents.name })
    .from(profileSuggestions)
    .leftJoin(agents, eq(profileSuggestions.agentId, agents.id))
    .where(inArray(profileSuggestions.status, status === "new" ? ["new"] : ["applied", "dismissed"]))
    .orderBy(desc(profileSuggestions.createdAt))
    .limit(status === "new" ? 200 : RECENT);
}

export async function countNewRewrites(db: Database): Promise<number> {
  const [row] = await db.select({ n: count() }).from(profileSuggestions).where(eq(profileSuggestions.status, "new"));
  return row.n;
}

/** Records what the owner did with a rewrite. LinkedIn itself is only ever changed by hand. */
export async function decideRewrite(
  db: Database,
  id: string,
  decision: { status: "applied" | "dismissed"; note: string | null },
): Promise<void> {
  await db.transaction(async (tx) => {
    const decided = await tx
      .update(profileSuggestions)
      .set({ status: decision.status, reviewNote: decision.note, decidedAt: new Date() })
      .where(and(eq(profileSuggestions.id, id), eq(profileSuggestions.status, "new")))
      .returning({ id: profileSuggestions.id });
    if (decided.length === 0) return;
    await recordAudit(tx, { actor: "owner", action: `rewrite.${decision.status}`, target: `rewrite:${id}` });
  });
}
