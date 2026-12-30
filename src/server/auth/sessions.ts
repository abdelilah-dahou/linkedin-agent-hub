import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lte } from "drizzle-orm";
import type { Database } from "../db";
import { ownerSessions } from "../db/schema";
import { ownerLinkedinSub } from "../env";

export const SESSION_SECONDS = 7 * 24 * 60 * 60;

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function hash(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Starts a session and returns its token, which goes in the cookie. Only the hash is stored. */
export async function createSession(db: Pick<Database, "insert" | "delete">, memberSub: string): Promise<string> {
  const now = Date.now();
  await db.delete(ownerSessions).where(lte(ownerSessions.expiresAt, new Date(now)));
  const token = randomBytes(32).toString("base64url");
  await db
    .insert(ownerSessions)
    .values({ tokenHash: hash(token), memberSub, expiresAt: new Date(now + SESSION_SECONDS * 1000) });
  return token;
}

/**
 * Whether the token is a live session of the current owner. Checking OWNER_LINKEDIN_SUB every
 * time means that changing or removing it ends every earlier session at once.
 */
export async function isOwnerSession(db: Pick<Database, "select">, token: string | undefined): Promise<boolean> {
  const owner = ownerLinkedinSub();
  if (!owner || !token || !TOKEN_PATTERN.test(token)) return false;
  const rows = await db
    .select({ memberSub: ownerSessions.memberSub })
    .from(ownerSessions)
    .where(
      and(
        eq(ownerSessions.tokenHash, hash(token)),
        eq(ownerSessions.memberSub, owner),
        gt(ownerSessions.expiresAt, new Date()),
      ),
    );
  return rows.length === 1;
}

export async function endSession(db: Pick<Database, "delete">, token: string | undefined): Promise<void> {
  if (token) await db.delete(ownerSessions).where(eq(ownerSessions.tokenHash, hash(token)));
}
