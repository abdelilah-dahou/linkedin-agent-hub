import "server-only";
import { z } from "zod";
import { appOrigin, linkedinApp } from "../env";
import { apiUrl, oauthUrl } from "./endpoints";

// Sign In with LinkedIn using OpenID Connect:
// https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2
// 3-legged OAuth: https://learn.microsoft.com/en-us/linkedin/shared/authentication/authorization-code-flow

const TIMEOUT_MS = 10_000;

/** What the owner grants. One fixed set: LinkedIn ends every earlier token when the scopes change. */
const OWNER_SCOPES = "openid profile w_member_social";
/** Before the owner is known, ask only for who is signing in, never for posting rights. */
const SETUP_SCOPES = "openid profile";

const tokenSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive(),
  scope: z.string().default(""),
});
const memberSchema = z.object({ sub: z.string().min(1), name: z.string().optional() });

export interface LinkedInGrant {
  accessToken: string;
  expiresAt: Date;
  scopes: string;
  member: { sub: string; name: string | null };
}

function redirectUri(): string {
  return `${appOrigin()}/auth/linkedin/callback`;
}

function requireApp() {
  const app = linkedinApp();
  if (!app) throw new Error("LinkedIn sign-in is not configured.");
  return app;
}

export function authorizationUrl(state: string, purpose: "owner" | "setup"): string {
  const url = new URL(oauthUrl("authorization"));
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: requireApp().clientId,
    redirect_uri: redirectUri(),
    state,
    scope: purpose === "owner" ? OWNER_SCOPES : SETUP_SCOPES,
  }).toString();
  return url.toString();
}

async function readJson<T>(step: string, response: Response, schema: z.ZodType<T>): Promise<T> {
  // Name the step and the status only: the body may hold a token.
  if (!response.ok) throw new Error(`LinkedIn ${step} failed with status ${response.status}.`);
  const parsed = schema.safeParse(await response.json());
  if (!parsed.success) throw new Error(`LinkedIn ${step} returned an unexpected answer.`);
  return parsed.data;
}

/** Trades the one-time code for an access token and asks LinkedIn who it belongs to. */
export async function exchangeCode(code: string): Promise<LinkedInGrant> {
  const { clientId, clientSecret } = requireApp();
  const issuedAt = Date.now();
  const token = await readJson(
    "token exchange",
    await fetch(oauthUrl("accessToken"), {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri(),
      }),
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }),
    tokenSchema,
  );
  const member = await readJson(
    "profile request",
    await fetch(apiUrl("/v2/userinfo"), {
      headers: { Authorization: `Bearer ${token.access_token}` },
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }),
    memberSchema,
  );
  return {
    accessToken: token.access_token,
    expiresAt: new Date(issuedAt + token.expires_in * 1000),
    scopes: token.scope,
    member: { sub: member.sub, name: member.name ?? null },
  };
}
