import "server-only";
import { recordAudit } from "../audit";
import type { Database } from "../db";
import { ownerLinkedinSub } from "../env";
import { saveConnection } from "../linkedin/connection";
import type { LinkedInGrant } from "../linkedin/oauth";
import { createSession, endSession } from "./sessions";

type SignInResult = { kind: "owner"; sessionToken: string } | { kind: "refused" } | { kind: "setup" };

/**
 * Decides what a completed LinkedIn sign-in may do.
 *
 * Until OWNER_LINKEDIN_SUB is set nobody is the owner: a visitor only learns their own member ID,
 * and nothing is stored. Claiming the app takes access to its Vercel settings, not being first.
 */
export async function completeSignIn(
  db: Database,
  grant: LinkedInGrant,
  previousSession?: string,
): Promise<SignInResult> {
  const owner = ownerLinkedinSub();
  if (!owner) return { kind: "setup" };
  if (grant.member.sub !== owner) {
    await recordAudit(db, { actor: "system", action: "sign_in.refused" });
    return { kind: "refused" };
  }
  const sessionToken = await db.transaction(async (tx) => {
    await endSession(tx, previousSession);
    await saveConnection(tx, grant);
    await recordAudit(tx, { actor: "owner", action: "sign_in", detail: { linkedinAccessUntil: grant.expiresAt } });
    return createSession(tx, owner);
  });
  return { kind: "owner", sessionToken };
}
