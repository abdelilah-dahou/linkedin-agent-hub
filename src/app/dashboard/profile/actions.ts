"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireOwner } from "@/server/auth/owner";
import { getDb } from "@/server/db";
import { decideRewrite } from "@/server/drafts/review";

const decisionSchema = z.object({
  id: z.uuid(),
  status: z.enum(["applied", "dismissed"]),
  note: z.string().trim().max(1000).optional(),
});

export async function decide(form: FormData): Promise<void> {
  await requireOwner();
  const input = decisionSchema.safeParse(Object.fromEntries(form));
  if (input.success) {
    const { id, status, note } = input.data;
    await decideRewrite(getDb(), id, { status, note: note || null });
  }
  refresh();
}
