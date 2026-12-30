import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";

/** LinkedIn's limits, in characters. */
const POST_MAX = 3000;
const SECTION_MAX = { headline: 220, about: 2600, experience: 2000 } as const;

// Control characters and text-direction overrides can make a draft look different from what
// would be published, so the owner could approve something they did not read.
const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;

const plainText = (max: number) =>
  z
    .string()
    .transform((value) => value.replace(/\r\n?/g, "\n").trim())
    .pipe(
      z
        .string()
        .min(1, "Write some text.")
        .max(max, `Keep it to ${max} characters.`)
        .refine((value) => !HIDDEN.test(value), "Remove control characters and text-direction overrides."),
    );

const oneLine = (max: number) => plainText(max).refine((value) => !value.includes("\n"), "Use a single line.");

export const postContentSchema = z
  .object({
    text: plainText(POST_MAX).describe(`The post, up to ${POST_MAX} characters. #hashtags work.`),
    link_url: z
      .url({ protocol: /^https$/, error: "Use a full https:// address." })
      .max(2000)
      .optional()
      .describe("A page to show as a link card under the post (https only)."),
    link_title: oneLine(200)
      .optional()
      .describe("The link card's title. Required with link_url: LinkedIn does not read it from the page."),
  })
  .refine((post) => Boolean(post.link_url) === Boolean(post.link_title), {
    error: "Give the link's address and its title together, or neither.",
    path: ["link_title"],
  });

export const rewriteSchema = z
  .object({
    section: z.enum(["headline", "about", "experience"]),
    text: plainText(SECTION_MAX.about).describe("The new text. Limits: headline 220, about 2600, experience 2000."),
    role: oneLine(200).optional().describe("Which role this rewrites. Required for experience."),
    rationale: plainText(1000).optional().describe("Why this is better, for the owner."),
  })
  .refine((rewrite) => rewrite.text.length <= SECTION_MAX[rewrite.section], {
    error: "Too long: a headline takes 220 characters, About 2600 and an experience entry 2000.",
    path: ["text"],
  })
  .refine((rewrite) => rewrite.section !== "experience" || rewrite.role, {
    error: "Say which role this rewrites.",
    path: ["role"],
  });

export type PostContent = z.infer<typeof postContentSchema>;
export type Rewrite = z.infer<typeof rewriteSchema>;

interface StoredContent {
  body: string;
  linkUrl: string | null;
  linkTitle: string | null;
}

export function toColumns(content: PostContent): StoredContent {
  return { body: content.text, linkUrl: content.link_url ?? null, linkTitle: content.link_title ?? null };
}

/** A fingerprint of everything that would be published. An approval is valid for one fingerprint. */
export function contentHash({ body, linkUrl, linkTitle }: StoredContent): string {
  return createHash("sha256").update(JSON.stringify([body, linkUrl, linkTitle]), "utf8").digest("hex");
}
