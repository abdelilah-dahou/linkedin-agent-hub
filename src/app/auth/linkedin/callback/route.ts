import { timingSafeEqual } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import {
  cookieOptions,
  SESSION_COOKIE,
  SETUP_COOKIE,
  SHORT_COOKIE_SECONDS,
  STATE_COOKIE,
} from "@/server/auth/cookies";
import { SESSION_SECONDS } from "@/server/auth/sessions";
import { sealVisitor } from "@/server/auth/setup";
import { completeSignIn } from "@/server/auth/sign-in";
import { getDb } from "@/server/db";
import { appOrigin } from "@/server/env";
import { exchangeCode } from "@/server/linkedin/oauth";

function sameState(expected: string | undefined, received: string | null): boolean {
  if (!expected || !received) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}

function to(path: string): NextResponse {
  return NextResponse.redirect(new URL(path, appOrigin()));
}

async function finish(request: NextRequest): Promise<NextResponse> {
  const params = request.nextUrl.searchParams;
  // Refuse a sign-in this browser did not start, before looking at anything else in the request.
  if (!sameState(request.cookies.get(STATE_COOKIE)?.value, params.get("state"))) return to("/sign-in?error=state");
  if (params.get("error")?.startsWith("user_cancelled")) return to("/sign-in?error=cancelled");
  const code = params.get("code");
  if (!code) return to("/sign-in?error=failed");

  try {
    const grant = await exchangeCode(code);
    const result = await completeSignIn(getDb(), grant, request.cookies.get(SESSION_COOKIE)?.value);
    if (result.kind === "refused") return to("/sign-in?error=not_owner");
    if (result.kind === "setup") {
      const response = to("/setup");
      response.cookies.set(SETUP_COOKIE, sealVisitor(grant.member), cookieOptions(SHORT_COOKIE_SECONDS));
      return response;
    }
    const response = to("/dashboard");
    response.cookies.set(SESSION_COOKIE, result.sessionToken, cookieOptions(SESSION_SECONDS));
    return response;
  } catch (error) {
    console.error("LinkedIn sign-in failed:", error instanceof Error ? error.message : "unknown reason");
    return to("/sign-in?error=failed");
  }
}

/** LinkedIn sends the browser back here. The state works once, whatever the outcome. */
export async function GET(request: NextRequest): Promise<Response> {
  const response = await finish(request);
  response.cookies.set(STATE_COOKIE, "", cookieOptions(0));
  return response;
}
