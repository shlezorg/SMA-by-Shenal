"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/viewer";
import { db } from "@/lib/db";
import { setEnquiryStatus } from "@/modules/public/enquiries";

const input = z.object({ id: z.string().uuid(), status: z.enum(["NEW", "HANDLED", "SPAM"]) });

export async function setEnquiryStatusAction(form: FormData) {
  const parsed = input.safeParse({ id: form.get("id"), status: form.get("status") });
  if (!parsed.success) return;
  const viewer = await getCurrentUser();
  // setEnquiryStatus checks enquiries.manage and throws a 403 for anyone else.
  await setEnquiryStatus(db, viewer, parsed.data.id, parsed.data.status);
  revalidatePath("/admin/enquiries");
  revalidatePath("/admin");
}
