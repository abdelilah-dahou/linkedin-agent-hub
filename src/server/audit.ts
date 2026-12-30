import "server-only";
import { desc, lt } from "drizzle-orm";
import type { Database } from "./db";
import { auditLog } from "./db/schema";

type AuditActor = "owner" | "system" | `agent:${string}`;

export interface AuditEntry {
  actor: AuditActor;
  action: string;
  target?: string;
  /** Never put tokens, secrets or full post bodies here. */
  detail?: Record<string, unknown>;
}

/** Appends one entry. Call it inside the same transaction as the change it records. */
export async function recordAudit(db: Pick<Database, "insert">, entry: AuditEntry): Promise<void> {
  await db.insert(auditLog).values({
    actor: entry.actor,
    action: entry.action,
    target: entry.target ?? null,
    detail: entry.detail ?? null,
  });
}

const PAGE = 50;

/** One page of the log, newest first. Pass the last id of a page to get the one after it. */
export async function readAudit(db: Pick<Database, "select">, before?: number) {
  const rows = await db
    .select()
    .from(auditLog)
    .where(before === undefined ? undefined : lt(auditLog.id, before))
    .orderBy(desc(auditLog.id))
    .limit(PAGE + 1);
  const entries = rows.slice(0, PAGE);
  return { entries, next: rows.length > PAGE ? entries[PAGE - 1].id : null };
}
