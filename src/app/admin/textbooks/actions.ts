"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ForbiddenError } from "@/lib/auth/permissions";
import { getCurrentUser } from "@/lib/auth/viewer";
import { db } from "@/lib/db";
import { AssessmentError } from "@/modules/assessments/errors";
import { importTextbookPack } from "@/modules/assessments/textbook-import";

export async function importTextbookAction(form: FormData) {
  const packId = z.string().regex(/^grade-\d\d-(en|si)$/).parse(form.get("packId"));
  const target = z.string().parse(form.get("courseId"));
  let to: string;
  try {
    const r = await importTextbookPack(db, await getCurrentUser(), packId, target === "new" ? { newCourse: true } : { courseId: z.string().uuid().parse(target) });
    const q = new URLSearchParams({
      ok: "imported",
      pack: packId,
      course: r.courseId,
      questions: String(r.questions),
      quizzes: String(r.quizzes),
      skipped: String(r.skippedQuestions),
    });
    to = `/admin/textbooks?${q}`;
  } catch (e) {
    if (!(e instanceof AssessmentError || e instanceof ForbiddenError)) throw e;
    to = `/admin/textbooks?error=${encodeURIComponent(e.message)}`;
  }
  revalidatePath("/admin", "layout");
  revalidatePath("/teacher", "layout");
  redirect(to);
}
