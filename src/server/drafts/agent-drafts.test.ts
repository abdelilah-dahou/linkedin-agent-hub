import { randomUUID } from "node:crypto";
import { eq, inArray, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generateAgentToken } from "../crypto";
import { getDb } from "../db";
import { agents, auditLog, posts, profileSuggestions } from "../db/schema";
import { createPostDraft, getOwnDraft, listOwnDrafts, proposeRewrite, updatePostDraft } from "./agent-drafts";

describe.runIf(process.env.DATABASE_URL)("an agent's drafts", () => {
  let mine = "";
  let other = "";

  async function newAgent() {
    const { hash, prefix } = generateAgentToken();
    const values = { name: `drafts-${randomUUID()}`, tokenHash: hash, tokenPrefix: prefix };
    const [row] = await getDb().insert(agents).values(values).returning({ id: agents.id });
    return row.id;
  }
  const statusOf = async (id: string) => (await getDb().select().from(posts).where(eq(posts.id, id)))[0];

  beforeAll(async () => {
    mine = await newAgent();
    other = await newAgent();
  });
  afterAll(async () => {
    const both = [mine, other];
    await getDb().delete(posts).where(inArray(posts.agentId, both));
    await getDb().delete(profileSuggestions).where(inArray(profileSuggestions.agentId, both));
    for (const id of both) await getDb().delete(auditLog).where(like(auditLog.actor, `agent:${id}`));
    await getDb().delete(agents).where(inArray(agents.id, both));
  });

  it("start as pending, whoever writes them", async () => {
    const post = await createPostDraft(getDb(), mine, { text: "Hello" });
    expect(post).toMatchObject({ kind: "post", status: "pending", text: "Hello", review_note: null });
    const rewrite = await proposeRewrite(getDb(), mine, { section: "headline", text: "Builder" });
    expect(rewrite).toMatchObject({ kind: "profile_rewrite", status: "new", section: "headline" });
  });

  it("lose their approval when the agent changes them", async () => {
    const { id } = await createPostDraft(getDb(), mine, { text: "Approved text" });
    await getDb().update(posts).set({ status: "approved", approvedHash: "x", decidedAt: new Date() }).where(eq(posts.id, id));
    await updatePostDraft(getDb(), mine, id, { text: "Something else" });
    expect(await statusOf(id)).toMatchObject({ status: "pending", approvedHash: null, body: "Something else" });
  });

  it("cannot be changed once published", async () => {
    const { id } = await createPostDraft(getDb(), mine, { text: "Live" });
    await getDb().update(posts).set({ status: "published" }).where(eq(posts.id, id));
    await expect(updatePostDraft(getDb(), mine, id, { text: "Edited" })).rejects.toThrow("cannot be changed");
    expect((await statusOf(id)).body).toBe("Live");
  });

  it("are invisible to other agents", async () => {
    const post = await createPostDraft(getDb(), other, { text: "Private" });
    const rewrite = await proposeRewrite(getDb(), other, { section: "about", text: "Private" });
    await expect(updatePostDraft(getDb(), mine, post.id, { text: "Hijacked" })).rejects.toThrow("no post with this id");
    await expect(getOwnDraft(getDb(), mine, post.id)).rejects.toThrow("no draft with this id");
    await expect(getOwnDraft(getDb(), mine, rewrite.id)).rejects.toThrow("no draft with this id");
    const listed = await listOwnDrafts(getDb(), mine);
    const ids = [...listed.posts, ...listed.profile_rewrites].map((draft) => draft.id);
    expect(ids).not.toContain(post.id);
    expect(ids).not.toContain(rewrite.id);
    expect((await statusOf(post.id)).body).toBe("Private");
  });

  it("carry the owner's review result back to the agent", async () => {
    const { id } = await createPostDraft(getDb(), mine, { text: "Too long" });
    await getDb().update(posts).set({ status: "rejected", reviewNote: "Shorter, please" }).where(eq(posts.id, id));
    expect(await getOwnDraft(getDb(), mine, id)).toMatchObject({ status: "rejected", review_note: "Shorter, please" });
  });

  it("stop at 50 waiting posts", async () => {
    const waiting = Array.from({ length: 50 }, () => ({ agentId: other, body: "x" }));
    await getDb().insert(posts).values(waiting);
    await expect(createPostDraft(getDb(), other, { text: "One more" })).rejects.toThrow("already have 50");
  });

  it("are audited without their text", async () => {
    const { id } = await createPostDraft(getDb(), mine, { text: "Secret launch" });
    const entries = await getDb().select().from(auditLog).where(eq(auditLog.target, `post:${id}`));
    expect(entries).toMatchObject([{ actor: `agent:${mine}`, action: "post.created" }]);
    expect(JSON.stringify(entries)).not.toContain("Secret launch");
  });
});
