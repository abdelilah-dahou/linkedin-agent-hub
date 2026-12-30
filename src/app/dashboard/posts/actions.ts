"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireOwner } from "@/server/auth/owner";
import { getDb } from "@/server/db";
import { postContentSchema } from "@/server/drafts/content";
import { publishPost, resolveUnknown } from "@/server/drafts/publish";
import { approvePost, editPost, rejectPost } from "@/server/drafts/review";

export interface ActionState {
  error?: string;
}

const readingSchema = z.object({ id: z.uuid(), seenHash: z.string().length(64) });
const noteSchema = z.string().trim().min(1).max(1000);
const INVALID = { error: "This page is out of date. Reload it and try again." };

export async function approve(_previous: ActionState, form: FormData): Promise<ActionState> {
  await requireOwner();
  const reading = readingSchema.safeParse(Object.fromEntries(form));
  if (!reading.success) return INVALID;
  const outcome = await approvePost(getDb(), reading.data);
  refresh();
  return outcome;
}

export async function reject(_previous: ActionState, form: FormData): Promise<ActionState> {
  await requireOwner();
  const reading = readingSchema.safeParse(Object.fromEntries(form));
  if (!reading.success) return INVALID;
  const note = noteSchema.safeParse(form.get("note"));
  if (!note.success) return { error: "Tell the agent what to change, in up to 1000 characters." };
  const outcome = await rejectPost(getDb(), reading.data, note.data);
  refresh();
  return outcome;
}

export async function saveEdit(_previous: ActionState, form: FormData): Promise<ActionState> {
  await requireOwner();
  const reading = readingSchema.safeParse(Object.fromEntries(form));
  if (!reading.success) return INVALID;
  const content = postContentSchema.safeParse({
    text: form.get("text"),
    link_url: form.get("link_url") || undefined,
    link_title: form.get("link_title") || undefined,
  });
  if (!content.success) return { error: content.error.issues[0]?.message ?? "Check the text and the link." };
  const outcome = await editPost(getDb(), reading.data, content.data);
  refresh();
  return outcome;
}

export async function publish(form: FormData): Promise<ActionState> {
  await requireOwner();
  const reading = readingSchema.safeParse(Object.fromEntries(form));
  if (!reading.success) return INVALID;
  const outcome = await publishPost(getDb(), reading.data.id, reading.data.seenHash);
  refresh();
  return outcome;
}

const answerSchema = z.object({ id: z.uuid(), online: z.enum(["yes", "no"]) });

export async function resolve(form: FormData): Promise<ActionState> {
  await requireOwner();
  const answer = answerSchema.safeParse(Object.fromEntries(form));
  if (!answer.success) return INVALID;
  const outcome = await resolveUnknown(getDb(), answer.data.id, answer.data.online === "yes");
  refresh();
  return outcome;
}
