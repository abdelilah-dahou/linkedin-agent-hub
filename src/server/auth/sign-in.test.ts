import { randomBytes } from "node:crypto";
import { count, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decryptSecret } from "../crypto";
import { getDb } from "../db";
import { auditLog, linkedinConnection, ownerSessions } from "../db/schema";
import { createSession, endSession, isOwnerSession } from "./sessions";
import { completeSignIn } from "./sign-in";

const key = randomBytes(32);
const owner = `owner-${randomBytes(4).toString("hex")}`;

function grantFor(sub: string) {
  return {
    accessToken: "linkedin-token",
    expiresAt: new Date(Date.now() + 60_000),
    scopes: "openid,profile,w_member_social",
    member: { sub, name: "Test Member" },
  };
}

async function sessionsOf(sub: string): Promise<number> {
  const [row] = await getDb().select({ n: count() }).from(ownerSessions).where(eq(ownerSessions.memberSub, sub));
  return row.n;
}

describe.runIf(process.env.DATABASE_URL)("signing in", () => {
  async function clean() {
    await getDb().delete(ownerSessions).where(eq(ownerSessions.memberSub, owner));
    await getDb().delete(linkedinConnection);
    await getDb().delete(auditLog).where(eq(auditLog.action, "sign_in"));
    await getDb().delete(auditLog).where(eq(auditLog.action, "sign_in.refused"));
  }
  beforeEach(async () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", key.toString("base64"));
    vi.stubEnv("OWNER_LINKEDIN_SUB", owner);
    await clean();
  });
  afterEach(async () => {
    await clean();
    vi.unstubAllEnvs();
  });

  it("gives the owner a session and stores the LinkedIn token encrypted", async () => {
    const result = await completeSignIn(getDb(), grantFor(owner));
    if (result.kind !== "owner") throw new Error("expected the owner");
    expect(await isOwnerSession(getDb(), result.sessionToken)).toBe(true);

    const [stored] = await getDb().select().from(linkedinConnection);
    expect(stored.accessTokenEnc).not.toContain("linkedin-token");
    expect(decryptSecret(stored.accessTokenEnc, key)).toBe("linkedin-token");
    const [session] = await getDb().select().from(ownerSessions).where(eq(ownerSessions.memberSub, owner));
    expect(session.tokenHash).not.toBe(result.sessionToken);
  });

  it("refuses anyone else and keeps nothing of theirs", async () => {
    expect(await completeSignIn(getDb(), grantFor("stranger"))).toEqual({ kind: "refused" });
    expect(await sessionsOf("stranger")).toBe(0);
    expect(await getDb().select().from(linkedinConnection)).toHaveLength(0);
  });

  it("lets nobody in while no owner is set, not even the first visitor", async () => {
    vi.stubEnv("OWNER_LINKEDIN_SUB", "  ");
    expect(await completeSignIn(getDb(), grantFor("first-visitor"))).toEqual({ kind: "setup" });
    expect(await sessionsOf("first-visitor")).toBe(0);
    expect(await getDb().select().from(linkedinConnection)).toHaveLength(0);
  });

  it("ends every session when the owner setting changes or is removed", async () => {
    const token = await createSession(getDb(), owner);
    vi.stubEnv("OWNER_LINKEDIN_SUB", "someone-else");
    expect(await isOwnerSession(getDb(), token)).toBe(false);
    vi.stubEnv("OWNER_LINKEDIN_SUB", "");
    expect(await isOwnerSession(getDb(), token)).toBe(false);
  });

  it("rejects expired, ended, unknown and malformed sessions", async () => {
    const expired = await createSession(getDb(), owner);
    await getDb().update(ownerSessions).set({ expiresAt: new Date(Date.now() - 1) });
    expect(await isOwnerSession(getDb(), expired)).toBe(false);

    const ended = await createSession(getDb(), owner);
    await endSession(getDb(), ended);
    for (const token of [ended, "A".repeat(43), "", undefined, "' or 1=1"]) {
      expect(await isOwnerSession(getDb(), token)).toBe(false);
    }
  });

  it("replaces the browser's earlier session when the owner reconnects", async () => {
    const earlier = await createSession(getDb(), owner);
    await completeSignIn(getDb(), grantFor(owner), earlier);
    expect(await isOwnerSession(getDb(), earlier)).toBe(false);
    expect(await sessionsOf(owner)).toBe(1);
  });
});
