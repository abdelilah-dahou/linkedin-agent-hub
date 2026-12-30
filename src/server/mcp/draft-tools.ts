import "server-only";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { getDb } from "../db";
import {
  createPostDraft,
  DraftError,
  getOwnDraft,
  listOwnDrafts,
  proposeRewrite,
  updatePostDraft,
} from "../drafts/agent-drafts";
import { postContentSchema, rewriteSchema } from "../drafts/content";
import { agentFromAuth } from "./auth";

const draftId = z.uuid().describe("The draft's id, from create_post_draft, propose_profile_rewrite or list_my_drafts.");

/** Turns a result into a tool answer. Only DraftError messages reach the agent. */
async function answer(work: Promise<Record<string, unknown>>) {
  try {
    const result = await work;
    return { content: [{ type: "text" as const, text: JSON.stringify(result) }], structuredContent: result };
  } catch (error) {
    if (!(error instanceof DraftError)) {
      console.error("MCP draft tool failed:", error instanceof Error ? error.name : "unknown error");
    }
    const text = error instanceof DraftError ? error.message : "Something went wrong on our side. Try again later.";
    return { content: [{ type: "text" as const, text }], isError: true };
  }
}

export function registerDraftTools(server: McpServer): void {
  server.registerTool(
    "create_post_draft",
    {
      title: "Create a post draft",
      description:
        "Sends a LinkedIn post to the owner for review. It is not published: only the owner can approve and publish it.",
      inputSchema: postContentSchema,
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (input, ctx) => answer(createPostDraft(getDb(), agentFromAuth(ctx.http?.authInfo).id, input)),
  );

  server.registerTool(
    "update_post_draft",
    {
      title: "Update a post draft",
      description:
        "Replaces the whole content of one of your posts, for example after the owner rejected it with a note. The owner reviews it again, even if it was already approved. Published posts cannot be changed.",
      inputSchema: z.object({ id: draftId, post: postContentSchema }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
    },
    async ({ id, post }, ctx) => answer(updatePostDraft(getDb(), agentFromAuth(ctx.http?.authInfo).id, id, post)),
  );

  server.registerTool(
    "propose_profile_rewrite",
    {
      title: "Propose a profile rewrite",
      description:
        "Suggests new text for the owner's LinkedIn headline, About section or one experience entry. The owner copies it into LinkedIn by hand if they like it.",
      inputSchema: rewriteSchema,
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (input, ctx) => answer(proposeRewrite(getDb(), agentFromAuth(ctx.http?.authInfo).id, input)),
  );

  server.registerTool(
    "list_my_drafts",
    {
      title: "List my drafts",
      description:
        "Your latest posts and profile rewrites, newest first, with their status and the owner's review note. You see only your own.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async (_input, ctx) => answer(listOwnDrafts(getDb(), agentFromAuth(ctx.http?.authInfo).id)),
  );

  server.registerTool(
    "get_my_draft",
    {
      title: "Get one of my drafts",
      description: "One of your posts or profile rewrites, with its status and the owner's review note.",
      inputSchema: z.object({ id: draftId }),
      annotations: { readOnlyHint: true },
    },
    async ({ id }, ctx) => answer(getOwnDraft(getDb(), agentFromAuth(ctx.http?.authInfo).id, id)),
  );
}
