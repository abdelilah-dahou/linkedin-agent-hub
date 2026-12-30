// Cookie names and options, shared with proxy.ts. The `__Host-` prefix makes the browser refuse
// the cookie unless it is Secure, for this exact host and for the whole site.

export const SESSION_COOKIE = "__Host-lah_session";
/** Ties a LinkedIn sign-in to the browser that started it. */
export const STATE_COOKIE = "__Host-lah_state";
/** Shows a first-time visitor their own LinkedIn member ID. Grants nothing. */
export const SETUP_COOKIE = "__Host-lah_setup";

export const SHORT_COOKIE_SECONDS = 600;

export function cookieOptions(maxAge: number) {
  // Lax, not Strict: the browser comes back from LinkedIn by a cross-site redirect.
  return { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge } as const;
}
