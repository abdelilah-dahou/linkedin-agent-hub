import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readAudit } from "../audit";
import { generateAgentToken } from "../crypto";
import { getDb } from "../db";
import { agents, auditLog, posts, profileSuggestions } from "../db/schema";
import { createPostDraft, getOwnDraft, proposeRewrite, updatePostDraft } from "./agent-drafts";
import { contentHash } from "./content";
import { approvePost, decideRewrite, editPost, getPost, rejectPost } from "./review";

describe.runIf(process.env.DATABASE_URL)("the owner's review", () => {
  let agentId = "";
  const targets: string[] = [];

  async function draft(text: string) {
    const { id } = await createPostDraft(getDb(), agentId, { text });
    targets.push(`post:${id}`);
    return { id, seenHash: (await getPost(getDb(), id))!.hash };
  }
  const stored = async (id: string) => (await getPost(getDb(), id))!.post;

  beforeAll(async () => {
    const { hash, prefix } = generateAgentToken();
    const values = { name: `review-${randomUUID()}`, tokenHash: hash, tokenPrefix: prefix };
    [{ id: agentId }] = await getDb().insert(agents).values(values).returning({ id: agents.id });
  });
  afterAll(async () => {
    await getDb().delete(posts).where(eq(posts.agentId, agentId));
    await getDb().delete(profileSuggestions).where(eq(profileSuggestions.agentId, agentId));
    await getDb().delete(auditLog).where(inArray(auditLog.target, targets));
    await getDb().delete(agents).where(eq(agents.id, agentId));
  });

  it("approves the exact text the owner read", async () => {
    const reading = await draft("Good post");
    expect(await approvePost(getDb(), reading)).toEqual({});
    const post = await stored(reading.id);
    expect(post).toMatchObject({ status: "approved", approvedHash: contentHash(post) });
  });

  it("refuses to approve text the agent changed after the owner opened it", async () => {
    const reading = await draft("Harmless");
    await updatePostDraft(getDb(), agentId, reading.id, { text: "Something the owner never saw" });
    expect((await approvePost(getDb(), reading)).error).toMatch(/changed while you were reading/);
    expect(await stored(reading.id)).toMatchObject({ status: "pending", approvedHash: null });
  });

  it("asks for approval again after any edit, including the owner's own", async () => {
    const reading = await draft("Version one");
    await approvePost(getDb(), reading);
    expect(await editPost(getDb(), reading, { text: "Version two" })).toEqual({});
    expect(await stored(reading.id)).toMatchObject({ status: "pending", approvedHash: null, body: "Version two" });
  });

  it("does not let an old page overwrite a newer version", async () => {
    const reading = await draft("Original");
    await updatePostDraft(getDb(), agentId, reading.id, { text: "Newer" });
    expect((await editPost(getDb(), reading, { text: "Based on the original" })).error).toBeTruthy();
    expect((await rejectPost(getDb(), reading, "No")).error).toBeTruthy();
    expect((await stored(reading.id)).body).toBe("Newer");
  });

  it("rejects with a note the agent can read, and withdraws an approval", async () => {
    const reading = await draft("Meh");
    await approvePost(getDb(), reading);
    await rejectPost(getDb(), reading, "Make it shorter");
    expect(await stored(reading.id)).toMatchObject({ status: "rejected", approvedHash: null });
    expect(await getOwnDraft(getDb(), agentId, reading.id)).toMatchObject({ review_note: "Make it shorter" });
  });

  it("leaves a published post alone", async () => {
    const reading = await draft("Live");
    await getDb().update(posts).set({ status: "published" }).where(eq(posts.id, reading.id));
    for (const attempt of [
      approvePost(getDb(), reading),
      rejectPost(getDb(), reading, "Too late"),
      editPost(getDb(), reading, { text: "Rewritten history" }),
    ]) {
      expect((await attempt).error).toBe("This post is already published.");
    }
    expect(await stored(reading.id)).toMatchObject({ status: "published", body: "Live" });
  });

  it("records each decision once, without the post's text", async () => {
    const reading = await draft("Confidential launch");
    await approvePost(getDb(), reading);
    await approvePost(getDb(), reading);
    const entries = await getDb().select().from(auditLog).where(eq(auditLog.target, `post:${reading.id}`));
    expect(entries.map((entry) => `${entry.actor.split(":")[0]} ${entry.action}`)).toEqual([
      "agent post.created",
      "owner post.approved",
    ]);
    expect(JSON.stringify(entries)).not.toContain("Confidential");
  });

  it("decides a profile rewrite once and tells the agent", async () => {
    const { id } = await proposeRewrite(getDb(), agentId, { section: "headline", text: "Builder" });
    targets.push(`rewrite:${id}`);
    await decideRewrite(getDb(), id, { status: "dismissed", note: "Not me" });
    await decideRewrite(getDb(), id, { status: "applied", note: null });
    expect(await getOwnDraft(getDb(), agentId, id)).toMatchObject({ status: "dismissed", review_note: "Not me" });
  });

  it("reads the audit log newest first, page by page", async () => {
    const rows = Array.from({ length: 60 }, () => ({ actor: "system", action: "test.page", target: "post:page-test" }));
    await getDb().insert(auditLog).values(rows);
    targets.push("post:page-test");
    const first = await readAudit(getDb());
    expect(first.entries).toHaveLength(50);
    const second = await readAudit(getDb(), first.next!);
    expect(second.entries[0].id).toBeLessThan(first.entries[49].id);
  });
});
