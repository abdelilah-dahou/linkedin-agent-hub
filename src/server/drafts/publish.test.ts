import { randomBytes, randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeLinkedIn, FAKE_OWNER, issueToken, postsOnline } from "../../../e2e/fake-linkedin.mjs";
import { getDb } from "../db";
import { auditLog, linkedinConnection, posts } from "../db/schema";
import { connectionStatus, saveConnection } from "../linkedin/connection";
import { contentHash } from "./content";
import { currentStatus, publishPost, resolveUnknown } from "./publish";
import { approvePost, editPost, rejectPost } from "./review";

interface SentPost {
  commentary: string;
  content?: unknown;
}

describe.runIf(process.env.DATABASE_URL)("publishing", () => {
  let server: Server;
  const ids: string[] = [];
  const day = 24 * 60 * 60 * 1000;

  const online = (text: string) => (postsOnline() as SentPost[]).filter((post) => post.commentary.includes(text));
  const stored = async (id: string) => (await getDb().select().from(posts).where(eq(posts.id, id)))[0];

  async function connect(expiresAt = new Date(Date.now() + 30 * day), scopes?: string) {
    const accessToken = issueToken(scopes);
    const member = FAKE_OWNER;
    await saveConnection(getDb(), { accessToken, expiresAt, scopes: scopes ?? "openid,profile,w_member_social", member });
  }

  /** A post with text unique to the test, already approved unless told otherwise. */
  async function draft(words: string, approved = true) {
    const body = `${words} ${randomUUID().slice(0, 8)}`;
    const [post] = await getDb().insert(posts).values({ body }).returning();
    ids.push(post.id);
    const reading = { id: post.id, seenHash: contentHash(post) };
    if (approved) expect(await approvePost(getDb(), reading)).toEqual({});
    return { ...reading, body, publish: () => publishPost(getDb(), reading.id, reading.seenHash) };
  }

  /** Runs a change while LinkedIn is still handling the next request, then gives this answer. */
  function whileSending(change: () => Promise<unknown>, status: number) {
    vi.spyOn(globalThis, "fetch").mockImplementationOnce(async () => {
      await change();
      return new Response("{}", { status });
    });
  }

  beforeAll(async () => {
    server = createFakeLinkedIn();
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    vi.stubEnv("LINKEDIN_FAKE_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
    vi.stubEnv("LINKEDIN_CLIENT_ID", "fake-client");
    vi.stubEnv("LINKEDIN_CLIENT_SECRET", "fake-secret");
    vi.stubEnv("OWNER_LINKEDIN_SUB", FAKE_OWNER.sub);
  });
  beforeEach(() => connect());
  afterAll(async () => {
    server.close();
    await getDb().delete(posts).where(inArray(posts.id, ids));
    const targets = ids.map((id) => `post:${id}`);
    await getDb().delete(auditLog).where(inArray(auditLog.target, targets));
    await getDb().delete(linkedinConnection);
    vi.unstubAllEnvs();
  });

  it("sends the approved text, link and title, and records where it is", async () => {
    const [row] = await getDb()
      .insert(posts)
      .values({ body: "Read this", linkUrl: "https://example.com/a", linkTitle: "A page" })
      .returning();
    ids.push(row.id);
    const seenHash = contentHash(row);
    await approvePost(getDb(), { id: row.id, seenHash });
    expect(await publishPost(getDb(), row.id, seenHash)).toEqual({});
    expect(await stored(row.id)).toMatchObject({
      status: "published",
      linkedinPostUrn: expect.stringMatching(/^urn:li:share:\d+$/),
      publishedAt: expect.any(Date),
    });
    expect(online("Read this")).toMatchObject([
      {
        author: "urn:li:person:owner-sub",
        visibility: "PUBLIC",
        lifecycleState: "PUBLISHED",
        content: { article: { source: "https://example.com/a", title: "A page" } },
      },
    ]);
  });

  it("posts once, however many clicks arrive together or later", async () => {
    const post = await draft("many clicks");
    const results = await Promise.all(Array.from({ length: 5 }, () => post.publish()));
    expect(results.filter((result) => !result.error)).toHaveLength(1);
    expect((await post.publish()).error).toMatch(/published/);
    expect(online(post.body)).toHaveLength(1);
  });

  it("waits for a click that is already publishing, then sends nothing", async () => {
    const post = await draft("two at once");
    let second: ReturnType<typeof post.publish> | undefined;
    await getDb().transaction(async (tx) => {
      await tx.update(posts).set({ status: "publishing", publishStartedAt: new Date() }).where(eq(posts.id, post.id));
      second = post.publish();
      // Long enough for the second click to reach the row that this transaction holds.
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
    expect((await second)?.error).toMatch(/publishing/);
    expect(online(post.body)).toHaveLength(0);
  });

  it("ignores a late answer when a newer attempt is under way", async () => {
    const post = await draft("late answer");
    const newer = randomUUID();
    whileSending(() => getDb().update(posts).set({ publishAttempt: newer }).where(eq(posts.id, post.id)), 201);
    await post.publish();
    expect(await stored(post.id)).toMatchObject({ status: "publishing", publishAttempt: newer });
  });

  it.each(["pending", "rejected"] as const)("refuses a %s post", async (status) => {
    const post = await draft("not approved", false);
    await getDb().update(posts).set({ status }).where(eq(posts.id, post.id));
    expect((await post.publish()).error).toBeTruthy();
    expect(online(post.body)).toHaveLength(0);
  });

  it("refuses text that is not the approved text, even if the status says approved", async () => {
    const post = await draft("approved words");
    await getDb().update(posts).set({ body: "swapped words" }).where(eq(posts.id, post.id));
    const nowStored = contentHash(await stored(post.id));
    for (const seen of [post.seenHash, nowStored]) {
      expect((await publishPost(getDb(), post.id, seen)).error).toMatch(/not the one you approved/);
    }
    expect(online("swapped words")).toHaveLength(0);
  });

  it("refuses when the owner's screen shows another version", async () => {
    const post = await draft("stale screen");
    expect((await publishPost(getDb(), post.id, "a".repeat(64))).error).toMatch(/not the one you approved/);
    expect(online(post.body)).toHaveLength(0);
  });

  it.each(["lost answer", "server trouble"])("never repeats a post after a %s", async (words) => {
    const post = await draft(words);
    await post.publish();
    expect((await stored(post.id)).status).toBe("unknown");
    expect((await post.publish()).error).toMatch(/unknown/);
    const reading = { id: post.id, seenHash: post.seenHash };
    expect((await editPost(getDb(), reading, { text: "x" })).error).toBeTruthy();
    expect((await rejectPost(getDb(), reading, "x")).error).toBeTruthy();
    expect(online(post.body)).toHaveLength(1);

    expect(await resolveUnknown(getDb(), post.id, true)).toEqual({});
    expect((await stored(post.id)).status).toBe("published");
    expect((await resolveUnknown(getDb(), post.id, false)).error).toBeTruthy();
    expect((await post.publish()).error).toBeTruthy();
    expect(online(post.body)).toHaveLength(1);
  });

  it("lets the owner try again after checking that the post is not online", async () => {
    const post = await draft("second chance");
    await getDb().update(posts).set({ status: "unknown" }).where(eq(posts.id, post.id));
    await resolveUnknown(getDb(), post.id, false);
    expect(await post.publish()).toEqual({});
    expect(online(post.body)).toHaveLength(1);
  });

  it("treats an attempt that never finished as unknown, but only after a while", async () => {
    const post = await draft("crashed");
    const crashed = { status: "publishing" as const, publishAttempt: randomUUID(), publishStartedAt: new Date() };
    await getDb().update(posts).set(crashed).where(eq(posts.id, post.id));
    expect(currentStatus(await stored(post.id))).toBe("publishing");
    expect((await resolveUnknown(getDb(), post.id, false)).error).toBeTruthy();

    await getDb().update(posts).set({ publishStartedAt: new Date(Date.now() - 180_000) }).where(eq(posts.id, post.id));
    expect(currentStatus(await stored(post.id))).toBe("unknown");
    expect((await post.publish()).error).toMatch(/unknown/);
    expect(online(post.body)).toHaveLength(0);
  });

  it("shows why LinkedIn refused, and allows another try", async () => {
    const post = await draft("refused content");
    await post.publish();
    expect(await stored(post.id)).toMatchObject({
      status: "failed",
      error: "LinkedIn refused the post: Content is not allowed",
    });
    await post.publish();
    expect((await stored(post.id)).status).toBe("failed");
  });

  it("does not try with expired, missing or insufficient access", async () => {
    const post = await draft("no access");
    await connect(new Date(Date.now() - 1000));
    expect((await post.publish()).error).toMatch(/Reconnect/);
    await connect(undefined, "openid,profile");
    expect((await post.publish()).error).toMatch(/permission to post/);
    await getDb().delete(linkedinConnection);
    expect((await post.publish()).error).toMatch(/Connect LinkedIn first/);
    expect((await stored(post.id)).status).toBe("approved");
    expect(online(post.body)).toHaveLength(0);
  });

  it("does not use a connection that belongs to someone other than the owner", async () => {
    const post = await draft("other owner");
    vi.stubEnv("OWNER_LINKEDIN_SUB", "someone-else");
    const result = await post.publish();
    vi.stubEnv("OWNER_LINKEDIN_SUB", FAKE_OWNER.sub);
    expect(result.error).toMatch(/Connect LinkedIn first/);
    expect(online(post.body)).toHaveLength(0);
  });

  it("never publishes from a preview", async () => {
    const post = await draft("preview");
    vi.stubEnv("VERCEL_ENV", "preview");
    const result = await post.publish();
    vi.stubEnv("VERCEL_ENV", undefined);
    expect(result.error).toMatch(/not set up/);
    expect(online(post.body)).toHaveLength(0);
  });

  it("marks the connection as ended when LinkedIn turns the token down", async () => {
    const post = await draft("revoked access");
    await new Promise((resolve) => setTimeout(resolve, 5));
    await post.publish();
    expect(await stored(post.id)).toMatchObject({ status: "failed", error: expect.stringMatching(/Reconnect/) });
    expect((await connectionStatus(getDb())).state).toBe("expired");
  });

  it("keeps a connection the owner renewed while the old token was being turned down", async () => {
    const post = await draft("renewed meanwhile");
    whileSending(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      await connect();
    }, 401);
    await post.publish();
    expect((await stored(post.id)).status).toBe("failed");
    expect((await connectionStatus(getDb())).state).toBe("connected");
  });
});
