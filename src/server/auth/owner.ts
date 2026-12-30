import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { getDb } from "../db";
import { SESSION_COOKIE } from "./cookies";
import { isOwnerSession } from "./sessions";

const isOwner = cache(async () => {
  // Real requests only: the owner's data is never part of a prefetched or prerendered page.
  await connection();
  return isOwnerSession(getDb(), (await cookies()).get(SESSION_COOKIE)?.value);
});

/**
 * Call this first in every owner-only page, route handler and Server Action. Anyone who is not
 * signed in as the owner goes to the sign-in page, and nothing after this line runs.
 */
export async function requireOwner(): Promise<void> {
  if (!(await isOwner())) redirect("/sign-in");
}
