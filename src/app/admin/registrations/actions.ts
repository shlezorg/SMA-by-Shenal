"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/viewer";
import { db } from "@/lib/db";
import { approveRegistration, rejectRegistration } from "@/modules/accounts/approval";

const input = z.object({ userId: z.string().uuid(), decision: z.enum(["approve", "reject"]) });

export async function decideRegistrationAction(form: FormData) {
  const parsed = input.safeParse({ userId: form.get("userId"), decision: form.get("decision") });
  if (!parsed.success) return;
  const viewer = await getCurrentUser();
  // approve/reject check users.manage themselves and throw a 403 for anyone else.
  if (parsed.data.decision === "approve") await approveRegistration(db, viewer, parsed.data.userId);
  else await rejectRegistration(db, viewer, parsed.data.userId);
  revalidatePath("/admin/registrations");
  revalidatePath("/admin");
}
