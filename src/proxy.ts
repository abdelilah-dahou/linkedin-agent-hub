import { type NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/server/auth/cookies";

/**
 * Sends visitors without a session cookie to sign-in early. This is a convenience, not the
 * protection: every owner-only page and action checks the session itself with requireOwner().
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = "/sign-in";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = { matcher: "/dashboard/:path*" };
