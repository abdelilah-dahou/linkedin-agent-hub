import "server-only";

const LOOPBACK_HOSTS = ["localhost", "127.0.0.1"];

/**
 * LINKEDIN_FAKE_URL points tests at a fake LinkedIn. It is ignored on Vercel and for any
 * address that is not this machine, so it can never send real tokens somewhere else.
 */
function fakeLinkedIn(): string | null {
  const value = process.env.LINKEDIN_FAKE_URL;
  if (!value || process.env.VERCEL) return null;
  const url = new URL(value);
  return LOOPBACK_HOSTS.includes(url.hostname) ? url.origin : null;
}

export function oauthUrl(path: "authorization" | "accessToken"): string {
  return `${fakeLinkedIn() ?? "https://www.linkedin.com"}/oauth/v2/${path}`;
}

export function apiUrl(path: "/v2/userinfo" | "/rest/posts"): string {
  return `${fakeLinkedIn() ?? "https://api.linkedin.com"}${path}`;
}
