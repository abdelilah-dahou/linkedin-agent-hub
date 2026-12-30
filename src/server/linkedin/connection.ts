import "server-only";
import { and, eq, lt } from "drizzle-orm";
import { decryptSecret, encryptSecret } from "../crypto";
import type { Database } from "../db";
import { linkedinConnection } from "../db/schema";
import { linkedinApp, ownerLinkedinSub, tokenEncryptionKey } from "../env";
import type { LinkedInGrant } from "./oauth";

const OWNER_ROW = "owner";
const WARN_BEFORE_MS = 7 * 24 * 60 * 60 * 1000;

export interface ConnectionStatus {
  state: "missing" | "connected" | "expiring" | "expired";
  name: string | null;
  expiresAt: Date | null;
}

/** Stores the owner's LinkedIn access, replacing any earlier one. The token is encrypted first. */
export async function saveConnection(db: Pick<Database, "insert">, grant: LinkedInGrant): Promise<void> {
  const values = {
    memberSub: grant.member.sub,
    name: grant.member.name,
    accessTokenEnc: encryptSecret(grant.accessToken, tokenEncryptionKey()),
    scopes: grant.scopes,
    expiresAt: grant.expiresAt,
    updatedAt: new Date(),
  };
  await db
    .insert(linkedinConnection)
    .values({ id: OWNER_ROW, ...values })
    .onConflictDoUpdate({ target: linkedinConnection.id, set: values });
}

/** What the dashboard shows about the connection. Never includes the token. */
export async function connectionStatus(db: Pick<Database, "select">): Promise<ConnectionStatus> {
  const [row] = await db
    .select({ name: linkedinConnection.name, expiresAt: linkedinConnection.expiresAt })
    .from(linkedinConnection)
    .where(eq(linkedinConnection.id, OWNER_ROW));
  if (!row) return { state: "missing", name: null, expiresAt: null };
  const left = row.expiresAt.getTime() - Date.now();
  return { ...row, state: left <= 0 ? "expired" : left <= WARN_BEFORE_MS ? "expiring" : "connected" };
}

const RECONNECT = "LinkedIn access has ended. Reconnect LinkedIn, then publish again.";

/** The access needed to post as the owner, or the reason there is none. Keep the token out of logs. */
export async function postingAccess(
  db: Pick<Database, "select">,
): Promise<{ accessToken: string; memberSub: string } | { error: string }> {
  if (!linkedinApp()) return { error: "LinkedIn is not set up in this environment." };
  const [row] = await db.select().from(linkedinConnection).where(eq(linkedinConnection.id, OWNER_ROW));
  if (!row || row.memberSub !== ownerLinkedinSub()) return { error: "Connect LinkedIn first." };
  if (row.expiresAt.getTime() <= Date.now()) return { error: RECONNECT };
  // LinkedIn separates the scopes with commas or spaces.
  if (!row.scopes.split(/[\s,]+/).includes("w_member_social")) {
    return { error: "LinkedIn did not give permission to post. Reconnect LinkedIn and allow it." };
  }
  try {
    return { accessToken: decryptSecret(row.accessTokenEnc, tokenEncryptionKey()), memberSub: row.memberSub };
  } catch {
    return { error: "The saved LinkedIn access cannot be read. Reconnect LinkedIn, then publish again." };
  }
}

/** LinkedIn turned this member's access down: show it as ended, unless the owner already reconnected. */
export async function endAccess(db: Pick<Database, "update">, usedBefore: Date): Promise<string> {
  await db
    .update(linkedinConnection)
    .set({ expiresAt: new Date() })
    .where(and(eq(linkedinConnection.id, OWNER_ROW), lt(linkedinConnection.updatedAt, usedBefore)));
  return RECONNECT;
}
