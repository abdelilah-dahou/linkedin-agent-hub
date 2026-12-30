import { randomBytes } from "node:crypto";
import { connection, NextResponse } from "next/server";
import { cookieOptions, SHORT_COOKIE_SECONDS, STATE_COOKIE } from "@/server/auth/cookies";
import { appOrigin, linkedinApp, ownerLinkedinSub, tokenEncryptionKey } from "@/server/env";
import { authorizationUrl } from "@/server/linkedin/oauth";

/** Starts a LinkedIn sign-in. Link to it with a plain <a>, never <Link>: it must not be prefetched. */
export async function GET(): Promise<Response> {
  await connection();
  try {
    tokenEncryptionKey();
    if (!linkedinApp()) throw new Error("LINKEDIN_CLIENT_ID or LINKEDIN_CLIENT_SECRET is missing.");
  } catch (error) {
    console.error("LinkedIn sign-in is not set up:", error instanceof Error ? error.message : "unknown reason");
    return NextResponse.redirect(new URL("/sign-in?error=not_configured", appOrigin()));
  }
  const state = randomBytes(32).toString("base64url");
  const response = NextResponse.redirect(authorizationUrl(state, ownerLinkedinSub() ? "owner" : "setup"));
  response.cookies.set(STATE_COOKIE, state, cookieOptions(SHORT_COOKIE_SECONDS));
  return response;
}
