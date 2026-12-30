import "server-only";
import { z } from "zod";
import { apiUrl } from "./endpoints";

// Posts API: https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api

/**
 * LinkedIn supports each version for at least a year; it refuses this one after 16 November 2027.
 * To move on, read the changelog, then change it here and in e2e/fake-linkedin.mjs.
 */
const API_VERSION = "202611";
const TIMEOUT_MS = 20_000;

interface PostInput {
  body: string;
  linkUrl: string | null;
  linkTitle: string | null;
}

type PublishOutcome =
  | { kind: "published"; urn: string | null }
  /** LinkedIn said no: nothing was posted. */
  | { kind: "refused"; status: number; reason: string }
  /** No clear answer: it may have been posted. */
  | { kind: "unknown" };

const RESERVED = /[\\|{}@[\]()<>#*_~]/g;
const escapeText = (text: string) => text.replace(RESERVED, String.raw`\$&`);

/**
 * Writes plain text in LinkedIn's "little" format, so that it appears exactly as approved.
 * Unescaped, LinkedIn would read characters such as ( or _ as markup. Hashtags stay hashtags.
 * https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/little-text-format
 */
export function toLittleText(text: string): string {
  const hashtag = /(?<![\p{L}\p{N}_])#([\p{L}\p{N}_]*\p{L}[\p{L}\p{N}_]*)/gu;
  let result = "";
  let end = 0;
  for (const match of text.matchAll(hashtag)) {
    result += `${escapeText(text.slice(end, match.index))}{hashtag|\\#|${escapeText(match[1])}}`;
    end = match.index + match[0].length;
  }
  return result + escapeText(text.slice(end));
}

const errorSchema = z.object({ message: z.string() });

async function refusal(response: Response, accessToken: string): Promise<string> {
  const parsed = errorSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) return `LinkedIn refused the post (status ${response.status}).`;
  return `LinkedIn refused the post: ${parsed.data.message.replaceAll(accessToken, "[hidden]").slice(0, 300)}`;
}

/** Sends one post, once. It never retries: LinkedIn offers no way to recognise a repeated request. */
export async function sendPost(
  access: { accessToken: string; memberSub: string },
  post: PostInput,
): Promise<PublishOutcome> {
  let response: Response;
  try {
    response = await fetch(apiUrl("/rest/posts"), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${access.accessToken}`,
        "Content-Type": "application/json",
        "LinkedIn-Version": API_VERSION,
        "X-Restli-Protocol-Version": "2.0.0",
      },
      body: JSON.stringify({
        author: `urn:li:person:${access.memberSub}`,
        commentary: toLittleText(post.body),
        visibility: "PUBLIC",
        distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
        ...(post.linkUrl && { content: { article: { source: post.linkUrl, title: post.linkTitle } } }),
        lifecycleState: "PUBLISHED",
        isReshareDisabledByAuthor: false,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { kind: "unknown" };
  }
  if (response.ok) return { kind: "published", urn: response.headers.get("x-restli-id") };
  // 4xx means LinkedIn did not accept the request, except 408, which is a timeout like the 5xx ones.
  if (response.status >= 400 && response.status < 500 && response.status !== 408) {
    return { kind: "refused", status: response.status, reason: await refusal(response, access.accessToken) };
  }
  return { kind: "unknown" };
}

/** The post's page on LinkedIn, for the owner to open. The app itself never visits it. */
export function postUrl(urn: string | null): string | null {
  return urn && /^urn:li:(share|ugcPost):\d+$/.test(urn) ? `https://www.linkedin.com/feed/update/${urn}/` : null;
}
