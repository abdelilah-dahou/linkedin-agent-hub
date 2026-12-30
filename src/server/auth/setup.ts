import "server-only";
import { z } from "zod";
import { decryptSecret, encryptSecret } from "../crypto";
import { tokenEncryptionKey } from "../env";

const visitorSchema = z.object({ sub: z.string(), name: z.string().nullable() });

type SetupVisitor = z.infer<typeof visitorSchema>;

/** Seals who just signed in, so the setup page can show it without putting it in a URL or the database. */
export function sealVisitor(visitor: SetupVisitor): string {
  return encryptSecret(JSON.stringify(visitor), tokenEncryptionKey());
}

/** The sealed visitor, or null if the cookie is missing, altered or from an older key. */
export function openVisitor(cookie: string | undefined): SetupVisitor | null {
  if (!cookie) return null;
  try {
    return visitorSchema.parse(JSON.parse(decryptSecret(cookie, tokenEncryptionKey())));
  } catch {
    return null;
  }
}
