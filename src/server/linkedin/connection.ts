import "server-only";
import { eq } from "drizzle-orm";
import { encryptSecret } from "../crypto";
import type { Database } from "../db";
import { linkedinConnection } from "../db/schema";
import { tokenEncryptionKey } from "../env";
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
