"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z, ZodError } from "zod";
import { getCurrentUser } from "@/lib/auth/viewer";
import { db } from "@/lib/db";
import { hitRateLimit } from "@/lib/rate-limit";
import { requestChildLink } from "@/modules/accounts/parents";
import { markNotificationsRead } from "@/modules/notifications";

export interface LinkState {
  ok: boolean;
  error: string | null;
}

export async function requestChildLinkAction(_prev: LinkState, form: FormData): Promise<LinkState> {
  const viewer = await getCurrentUser();
  // Each attempt counts, so student codes can't be guessed quickly.
  const limit = await hitRateLimit(db, `child-link:${viewer?.id ?? (await headers()).get("x-forwarded-for") ?? "anon"}`, 5, 600);
  if (!limit.allowed) return { ok: false, error: `Too many attempts. Try again in ${Math.ceil(limit.retryAfterSec / 60)} minutes.` };
  try {
    const r = await requestChildLink(db, viewer, {
      studentCode: String(form.get("studentCode") ?? ""),
      studentName: String(form.get("studentName") ?? ""),
      relationship: String(form.get("relationship") ?? "") as "MOTHER",
    });
    if (!r.ok) return { ok: false, error: r.error };
  } catch (e) {
    if (e instanceof ZodError) return { ok: false, error: e.issues[0]?.message ?? "Please check the form." };
    throw e;
  }
  revalidatePath("/parent", "layout");
  return { ok: true, error: null };
}

export async function markParentNotificationsReadAction(form: FormData) {
  const id = form.get("id");
  const ids = typeof id === "string" && z.string().uuid().safeParse(id).success ? [id] : ("all" as const);
  await markNotificationsRead(db, await getCurrentUser(), ids);
  revalidatePath("/parent", "layout");
}
