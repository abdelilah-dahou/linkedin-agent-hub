"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cookieOptions, SESSION_COOKIE } from "@/server/auth/cookies";
import { requireOwner } from "@/server/auth/owner";
import { endSession } from "@/server/auth/sessions";
import { getDb } from "@/server/db";

export async function signOut(): Promise<void> {
  await requireOwner();
  const jar = await cookies();
  await endSession(getDb(), jar.get(SESSION_COOKIE)?.value);
  jar.set(SESSION_COOKIE, "", cookieOptions(0));
  redirect("/sign-in");
}
