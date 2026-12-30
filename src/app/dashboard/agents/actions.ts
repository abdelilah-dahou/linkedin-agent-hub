"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createAgent, revokeAgent } from "@/server/agents";
import { requireOwner } from "@/server/auth/owner";
import { getDb } from "@/server/db";
import { agentClient } from "@/server/db/schema";

const newAgentSchema = z.object({
  name: z.string().trim().min(1).max(60),
  client: z.enum(agentClient.enumValues),
});

export interface NewAgentState {
  error?: string;
  /** Shown once. It is in this answer only: the database keeps a hash. */
  created?: { name: string; token: string };
}

export async function addAgent(_previous: NewAgentState, form: FormData): Promise<NewAgentState> {
  await requireOwner();
  const input = newAgentSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Enter a name of 1 to 60 characters and choose the app." };
  const token = await createAgent(getDb(), input.data);
  if (!token) return { error: "Another agent already has this name. Choose a different one." };
  refresh();
  return { created: { name: input.data.name, token } };
}

export async function revoke(form: FormData): Promise<void> {
  await requireOwner();
  const id = z.uuid().safeParse(form.get("id"));
  if (id.success) await revokeAgent(getDb(), id.data);
  refresh();
}
