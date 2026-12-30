import "server-only";
import { z } from "zod";

// Server configuration, read lazily so `next build` works before the variables exist.
// Values come from Vercel (Settings > Environment Variables) or `.env.local` in development.

const databaseUrlSchema = z.url({ protocol: /^postgres(ql)?$/ });
const encryptionKeySchema = z
  .string()
  .transform((value) => Buffer.from(value, "base64"))
  .refine((key) => key.length === 32, "TOKEN_ENCRYPTION_KEY must be 32 bytes, base64-encoded (openssl rand -base64 32).");

function read<T>(name: string, schema: z.ZodType<T, string>): T {
  const result = schema.safeParse(process.env[name]);
  if (!result.success) {
    // Name the variable, never its value.
    throw new Error(`${name} is missing or invalid: ${result.error.issues[0]?.message ?? "invalid"}`);
  }
  return result.data;
}

export function databaseUrl(): string {
  return read("DATABASE_URL", databaseUrlSchema);
}

/** Key for encrypting LinkedIn tokens at rest. */
export function tokenEncryptionKey(): Buffer {
  return read("TOKEN_ENCRYPTION_KEY", encryptionKeySchema);
}

/** This app's public address: APP_ORIGIN if set, else Vercel's production domain, else localhost. */
export function appOrigin(): string {
  const configured = process.env.APP_ORIGIN?.trim();
  if (configured) return new URL(configured).origin;
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (production) return `https://${production}`;
  return `http://localhost:${process.env.PORT ?? 3000}`;
}

/** The LinkedIn developer app, or null when sign-in is not set up. */
export function linkedinApp(): { clientId: string; clientSecret: string } | null {
  // A preview runs unmerged code on a copy of the production data: it never talks to LinkedIn.
  if (process.env.VERCEL_ENV === "preview") return null;
  const clientId = process.env.LINKEDIN_CLIENT_ID?.trim();
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/** The only LinkedIn member who may sign in, or null until the owner has set it. */
export function ownerLinkedinSub(): string | null {
  return process.env.OWNER_LINKEDIN_SUB?.trim() || null;
}
