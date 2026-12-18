"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/viewer";
import { db } from "@/lib/db";
import { decideEnrolment } from "@/modules/learning/enrolment";

const input = z.object({ enrolmentId: z.string().uuid(), decision: z.enum(["approve", "reject"]) });

export async function decideEnrolmentAction(form: FormData) {
  const parsed = input.safeParse({ enrolmentId: form.get("enrolmentId"), decision: form.get("decision") });
  if (!parsed.success) return;
  // decideEnrolment checks enrolments.manage and throws a 403 for anyone else.
  await decideEnrolment(db, await getCurrentUser(), parsed.data.enrolmentId, parsed.data.decision);
  revalidatePath("/admin/enrolments");
  revalidatePath("/admin");
}
